'use strict';
/**
 * Background jobs: deadline reminders and data-retention housekeeping.
 * Runs in-process on an interval (single Railway instance). Each reminder is
 * de-duplicated so users are not notified more than once per period.
 */
const { Op } = require('sequelize');
const config = require('../config');
const db = require('../models');
const { notifyUsers, usersWithPermission, alreadyNotified } = require('./notification.service');

let timer = null;
const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);

async function remindOnce(userIds, payload, periodMs) {
  const since = new Date(Date.now() - periodMs);
  const targets = [];
  for (const id of [...new Set(userIds.filter(Boolean))]) {
    if (!(await alreadyNotified(id, payload.type, payload.entityId, since))) targets.push(id);
  }
  await notifyUsers(targets, payload);
}

async function overdueTasks() {
  const tasks = await db.Task.findAll({
    where: { status: { [Op.notIn]: ['done', 'cancelled'] }, dueDate: { [Op.lt]: iso(new Date()) }, assigneeId: { [Op.ne]: null } },
    attributes: ['id', 'title', 'assigneeId'],
    limit: 2000,
  });
  for (const t of tasks) {
    await remindOnce([t.assigneeId], { type: 'task.overdue', titleAr: `مهمة متأخرة: ${t.title}`, titleEn: `Overdue task: ${t.title}`, link: '/tasks', entity: 'Task', entityId: t.id }, DAY);
  }
}

async function overdueDecisions() {
  const rows = await db.Decision.findAll({
    where: { status: { [Op.in]: ['pending', 'in_progress'] }, dueDate: { [Op.lt]: iso(new Date()) }, responsibleId: { [Op.ne]: null } },
    attributes: ['id', 'title', 'responsibleId'],
  });
  for (const d of rows) {
    await remindOnce([d.responsibleId], { type: 'decision.overdue', titleAr: `قرار متأخر التنفيذ: ${d.title}`, titleEn: `Overdue decision: ${d.title}`, link: '/meetings/decisions', entity: 'Decision', entityId: d.id }, DAY);
  }
}

async function agreementsAndReports() {
  const in30 = iso(new Date(Date.now() + 30 * DAY));
  const in7 = iso(new Date(Date.now() + 7 * DAY));
  const today = iso(new Date());
  const managers = await usersWithPermission('partners:update');
  const expiring = await db.Agreement.findAll({ where: { status: 'active', endDate: { [Op.between]: [today, in30] } } });
  for (const a of expiring) {
    await remindOnce([...managers, a.createdById], { type: 'agreement.expiring', titleAr: `اتفاقية تنتهي قريباً: ${a.title} (${a.endDate})`, titleEn: `Agreement expiring soon: ${a.title} (${a.endDate})`, link: '/partners/agreements', entity: 'Agreement', entityId: a.id }, 7 * DAY);
  }
  const reports = await db.Agreement.findAll({ where: { status: 'active', nextReportDue: { [Op.lte]: in7 } } });
  for (const a of reports) {
    await remindOnce([...managers, a.createdById], { type: 'agreement.report_due', titleAr: `موعد تقرير للمانح: ${a.title} (${a.nextReportDue})`, titleEn: `Donor report due: ${a.title} (${a.nextReportDue})`, link: '/partners/agreements', entity: 'Agreement', entityId: a.id }, 3 * DAY);
  }
  // Auto-expire agreements past end date
  await db.Agreement.update({ status: 'expired' }, { where: { status: 'active', endDate: { [Op.lt]: today } } });
}

async function contractsExpiring() {
  const in30 = iso(new Date(Date.now() + 30 * DAY));
  const hr = await usersWithPermission('hr:update');
  const rows = await db.EmploymentContract.findAll({
    where: { status: 'active', endDate: { [Op.between]: [iso(new Date()), in30] } },
    include: [{ model: db.Employee, as: 'employee', attributes: ['fullNameAr', 'fullNameEn'] }],
  });
  for (const ct of rows) {
    const name = ct.employee ? ct.employee.fullNameAr : '';
    await remindOnce(hr, { type: 'contract.expiring', titleAr: `عقد ينتهي قريباً: ${name} (${ct.endDate})`, titleEn: `Contract expiring: ${ct.employee ? ct.employee.fullNameEn || name : ''} (${ct.endDate})`, link: '/hr/contracts', entity: 'EmploymentContract', entityId: ct.id }, 7 * DAY);
  }
}

async function assetMaintenance() {
  const inv = await usersWithPermission('inventory:update');
  const rows = await db.Asset.findAll({ where: { status: { [Op.notIn]: ['disposed', 'lost'] }, nextMaintenanceDate: { [Op.lte]: iso(new Date(Date.now() + 7 * DAY)) } } });
  for (const a of rows) {
    await remindOnce(inv, { type: 'asset.maintenance_due', titleAr: `صيانة مستحقة للأصل ${a.assetNumber}`, titleEn: `Maintenance due for asset ${a.assetNumber}`, link: '/inventory/assets', entity: 'Asset', entityId: a.id }, 7 * DAY);
  }
}

/** Data retention policy (SRD §7.12). Values configurable via Settings table. */
async function retention() {
  const setting = await db.Setting.findByPk('retention');
  const policy = { auditLogDays: 2555, readNotificationDays: 180, refreshTokenDays: 30, ...(setting ? setting.value : {}) };
  await db.RefreshToken.destroy({ where: { expiresAt: { [Op.lt]: new Date(Date.now() - policy.refreshTokenDays * DAY) } } });
  await db.Notification.destroy({ where: { isRead: true, createdAt: { [Op.lt]: new Date(Date.now() - policy.readNotificationDays * DAY) } } });
  await db.AuditLog.destroy({ where: { createdAt: { [Op.lt]: new Date(Date.now() - policy.auditLogDays * DAY) } } });
}

async function runAll() {
  const jobs = { overdueTasks, overdueDecisions, agreementsAndReports, contractsExpiring, assetMaintenance, retention };
  for (const [name, job] of Object.entries(jobs)) {
    try {
      await job();
    } catch (err) {
      console.error(`[scheduler] ${name} failed:`, err.message);
    }
  }
}

function start() {
  if (timer) return;
  const interval = config.scheduler.intervalMinutes * 60 * 1000;
  setTimeout(runAll, 15000).unref();
  timer = setInterval(runAll, interval);
  timer.unref();
  console.log(`[scheduler] started (every ${config.scheduler.intervalMinutes} min)`);
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, runAll };
