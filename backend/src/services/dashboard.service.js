'use strict';
const { Op, fn, col, literal } = require('sequelize');
const db = require('../models');
const { scopeWhere } = require('./resource.service');

const today = () => new Date().toISOString().slice(0, 10);

/** Group-by count helper returning { key: count }. */
async function countBy(model, field, where = {}) {
  const rows = await model.findAll({ where, attributes: [[col(field), 'key'], [fn('COUNT', col('id')), 'count']], group: [field], raw: true });
  return Object.fromEntries(rows.map((r) => [r.key ?? 'unknown', Number(r.count)]));
}

/**
 * Build the dashboard payload. Every section is included only if the user holds the
 * corresponding view permission, and all figures respect the user's data scope.
 */
async function buildDashboard(user) {
  const out = { generatedAt: new Date().toISOString(), sections: [] };
  const year = new Date().getFullYear();
  const yearStart = `${year}-01-01`;
  const tasks = [];

  // Organization snapshot (all dashboard users)
  tasks.push(
    (async () => {
      out.organization = {
        offices: await db.Office.count({ where: { isActive: true } }),
        departments: await db.Department.count(),
      };
    })()
  );

  // My tasks (every user)
  tasks.push(
    (async () => {
      const mine = { assigneeId: user.id, status: { [Op.notIn]: ['done', 'cancelled'] } };
      const [open, overdue, upcoming] = await Promise.all([
        db.Task.count({ where: mine }),
        db.Task.count({ where: { ...mine, dueDate: { [Op.lt]: today() } } }),
        db.Task.findAll({
          where: mine,
          order: [['dueDate', 'ASC NULLS LAST']],
          limit: 6,
          attributes: ['id', 'title', 'dueDate', 'priority', 'status', 'progress'],
        }),
      ]);
      out.myTasks = { open, overdue, upcoming };
    })()
  );

  if (user.can('tasks:view')) {
    out.sections.push('tasks');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['assigneeId', 'createdById'] });
        const [byStatus, overdue] = await Promise.all([
          countBy(db.Task, 'status', where),
          db.Task.count({ where: { [Op.and]: [where, { status: { [Op.notIn]: ['done', 'cancelled'] }, dueDate: { [Op.lt]: today() } }] } }),
        ]);
        const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
        out.tasks = { byStatus, overdue, total, completionRate: total ? Math.round(((byStatus.done || 0) / total) * 100) : 0 };
      })()
    );
  }

  if (user.can('programs:view')) {
    out.sections.push('programs');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['managerId', 'createdById'] });
        const [byStatus, totals, bySector, recent, activitiesInProgress, programs] = await Promise.all([
          countBy(db.Project, 'status', where),
          db.Project.findOne({
            where,
            attributes: [
              [fn('COALESCE', fn('SUM', col('budget')), 0), 'budget'],
              [fn('COALESCE', fn('AVG', col('progress')), 0), 'avgProgress'],
              [fn('COALESCE', fn('SUM', col('beneficiariesTarget')), 0), 'beneficiariesTarget'],
              [fn('COALESCE', fn('SUM', col('beneficiariesReached')), 0), 'beneficiariesReached'],
            ],
            raw: true,
          }),
          countBy(db.Project, 'sector', where),
          db.Project.findAll({
            where: { [Op.and]: [where, { status: { [Op.in]: ['active', 'planning', 'on_hold'] } }] },
            attributes: ['id', 'code', 'nameAr', 'nameEn', 'progress', 'status', 'endDate', 'budget', 'currency'],
            order: [['endDate', 'ASC NULLS LAST']],
            limit: 8,
          }),
          db.Activity.count({ where: { status: 'in_progress' } }),
          db.Program.count({ where: { status: 'active' } }),
        ]);
        const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
        out.programs = {
          activePrograms: programs,
          totalProjects: total,
          activeProjects: byStatus.active || 0,
          completedProjects: (byStatus.completed || 0) + (byStatus.closed || 0),
          byStatus,
          bySector,
          totalBudget: Number(totals.budget),
          avgProgress: Math.round(Number(totals.avgProgress)),
          beneficiariesTarget: Number(totals.beneficiariesTarget),
          beneficiariesReached: Number(totals.beneficiariesReached),
          activitiesInProgress,
          projects: recent,
        };
      })()
    );
  }

  if (user.can('finance:view')) {
    out.sections.push('finance');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['createdById'] });
        const approvedThisYear = { [Op.and]: [where, { status: 'approved', date: { [Op.gte]: yearStart } }] };
        const sumType = async (type) => {
          const row = await db.Transaction.findOne({
            where: { [Op.and]: [approvedThisYear, { type }] },
            attributes: [[fn('COALESCE', fn('SUM', literal('"amount" * "exchangeRate"')), 0), 'total']],
            raw: true,
          });
          return Number(row ? row.total : 0);
        };
        const [income, expense, monthly, budgetTotals, pendingApprovals] = await Promise.all([
          sumType('income'),
          sumType('expense'),
          db.Transaction.findAll({
            where: approvedThisYear,
            attributes: [
              [fn('to_char', col('date'), 'YYYY-MM'), 'month'],
              'type',
              [fn('SUM', literal('"amount" * "exchangeRate"')), 'total'],
            ],
            group: [fn('to_char', col('date'), 'YYYY-MM'), 'type'],
            raw: true,
          }),
          db.BudgetLine.findOne({
            attributes: [
              [fn('COALESCE', fn('SUM', col('plannedAmount')), 0), 'planned'],
              [fn('COALESCE', fn('SUM', col('spentAmount')), 0), 'spent'],
            ],
            include: [{ model: db.Budget, as: 'budget', attributes: [], where: { status: { [Op.in]: ['approved', 'submitted'] }, fiscalYear: year } }],
            raw: true,
          }),
          user.can('finance:approve')
            ? Promise.all([
                db.Transaction.count({ where: { [Op.and]: [where, { status: 'submitted' }] } }),
                db.Payment.count({ where: { [Op.and]: [where, { status: 'pending' }] } }),
                db.Advance.count({ where: { [Op.and]: [where, { status: 'requested' }] } }),
                db.Budget.count({ where: { [Op.and]: [where, { status: 'submitted' }] } }),
              ]).then(([t, p, a, b]) => ({ transactions: t, payments: p, advances: a, budgets: b }))
            : null,
        ]);
        const months = [];
        for (let m = 1; m <= 12; m += 1) {
          const key = `${year}-${String(m).padStart(2, '0')}`;
          const inc = monthly.find((r) => r.month === key && r.type === 'income');
          const exp = monthly.find((r) => r.month === key && r.type === 'expense');
          months.push({ month: key, income: inc ? Number(inc.total) : 0, expense: exp ? Number(exp.total) : 0 });
        }
        const planned = Number(budgetTotals ? budgetTotals.planned : 0);
        const spent = Number(budgetTotals ? budgetTotals.spent : 0);
        out.finance = {
          year,
          income,
          expense,
          balance: income - expense,
          monthly: months,
          budgetPlanned: planned,
          budgetSpent: spent,
          executionRate: planned ? Math.round((spent / planned) * 1000) / 10 : 0,
          pendingApprovals,
        };
      })()
    );
  }

  if (user.can('hr:view')) {
    out.sections.push('hr');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', department: 'departmentId', own: ['userId'] });
        const [byStatus, byDepartment, pendingLeaves, onLeaveToday] = await Promise.all([
          countBy(db.Employee, 'status', where),
          db.Employee.findAll({
            where: { [Op.and]: [where, { status: { [Op.ne]: 'terminated' } }] },
            attributes: [[col('department.nameAr'), 'nameAr'], [col('department.nameEn'), 'nameEn'], [fn('COUNT', col('Employee.id')), 'count']],
            include: [{ model: db.Department, as: 'department', attributes: [] }],
            group: [col('department.id'), col('department.nameAr'), col('department.nameEn')],
            raw: true,
          }),
          db.LeaveRequest.count({ where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), { status: 'pending' }] } }),
          db.LeaveRequest.count({ where: { status: 'approved', startDate: { [Op.lte]: today() }, endDate: { [Op.gte]: today() } } }),
        ]);
        out.hr = {
          totalEmployees: Object.entries(byStatus).filter(([k]) => k !== 'terminated').reduce((a, [, v]) => a + v, 0),
          byStatus,
          byDepartment: byDepartment.map((r) => ({ nameAr: r.nameAr || '—', nameEn: r.nameEn || '—', count: Number(r.count) })),
          pendingLeaves,
          onLeaveToday,
        };
      })()
    );
  }

  if (user.can('procurement:view')) {
    out.sections.push('procurement');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['createdById'] });
        const [pendingPR, openPO, poValue] = await Promise.all([
          db.PurchaseRequest.count({ where: { [Op.and]: [where, { status: 'submitted' }] } }),
          db.PurchaseOrder.count({ where: { [Op.and]: [where, { status: { [Op.in]: ['approved', 'sent', 'partially_received'] } }] } }),
          db.PurchaseOrder.sum('totalAmount', { where: { [Op.and]: [where, { orderDate: { [Op.gte]: yearStart }, status: { [Op.ne]: 'cancelled' } }] } }),
        ]);
        out.procurement = { pendingRequests: pendingPR, openOrders: openPO, ordersValueThisYear: poValue || 0 };
      })()
    );
  }

  if (user.can('inventory:view')) {
    out.sections.push('inventory');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['createdById'] });
        const [items, lowStock, assets, maintenanceDue] = await Promise.all([
          db.InventoryItem.count({ where: { [Op.and]: [where, { isActive: true }] } }),
          db.InventoryItem.count({ where: { [Op.and]: [where, { isActive: true, quantity: { [Op.lte]: col('reorderLevel') } }] } }),
          db.Asset.count({ where: { [Op.and]: [where, { status: { [Op.ne]: 'disposed' } }] } }),
          db.Asset.count({ where: { [Op.and]: [where, { nextMaintenanceDate: { [Op.lte]: today() }, status: { [Op.ne]: 'disposed' } }] } }),
        ]);
        out.inventory = { items, lowStock, assets, maintenanceDue };
      })()
    );
  }

  if (user.can('partners:view')) {
    out.sections.push('partners');
    tasks.push(
      (async () => {
        const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
        const [donors, partners, activeAgreements, expiringSoon, reportsDue] = await Promise.all([
          db.Donor.count({ where: { status: 'active' } }),
          db.Partner.count({ where: { status: 'active' } }),
          db.Agreement.count({ where: { status: 'active' } }),
          db.Agreement.count({ where: { status: 'active', endDate: { [Op.between]: [today(), in30] } } }),
          db.Agreement.count({ where: { status: 'active', nextReportDue: { [Op.lte]: in30 } } }),
        ]);
        out.partners = { donors, partners, activeAgreements, expiringSoon, reportsDue };
      })()
    );
  }

  if (user.can('meal:view')) {
    out.sections.push('meal');
    tasks.push(
      (async () => {
        const indicators = await db.Indicator.findAll({ attributes: ['baseline', 'target', 'actual'], raw: true });
        const ach = indicators.map((i) => {
          const range = i.target - i.baseline;
          return range ? Math.max(0, Math.min(150, ((i.actual - i.baseline) / range) * 100)) : 0;
        });
        const [visits, evaluations] = await Promise.all([
          db.MonitoringVisit.count({ where: { visitDate: { [Op.gte]: yearStart } } }),
          db.Evaluation.count({ where: { status: { [Op.ne]: 'completed' } } }),
        ]);
        out.meal = {
          indicators: indicators.length,
          avgAchievement: ach.length ? Math.round(ach.reduce((a, b) => a + b, 0) / ach.length) : 0,
          onTrack: ach.filter((a) => a >= 75).length,
          offTrack: ach.filter((a) => a < 50).length,
          visitsThisYear: visits,
          ongoingEvaluations: evaluations,
        };
      })()
    );
  }

  if (user.can('psea:view')) {
    out.sections.push('psea');
    tasks.push(
      (async () => {
        const [newComplaints, openCases, critical] = await Promise.all([
          db.Complaint.count({ where: { status: 'received' } }),
          db.Case.count({ where: { status: { [Op.ne]: 'closed' } } }),
          db.Case.count({ where: { status: { [Op.ne]: 'closed' }, priority: 'critical' } }),
        ]);
        out.psea = { newComplaints, openCases, critical };
      })()
    );
  }

  if (user.can('meetings:view')) {
    out.sections.push('meetings');
    tasks.push(
      (async () => {
        const where = scopeWhere(user, { office: 'officeId', own: ['organizerId', 'createdById'], extra: (u) => [{ participants: { [Op.contains]: [u.id] } }] });
        const [upcoming, pendingDecisions] = await Promise.all([
          db.Meeting.findAll({
            where: { [Op.and]: [where, { scheduledAt: { [Op.gte]: new Date() }, status: 'scheduled' }] },
            attributes: ['id', 'title', 'scheduledAt', 'location', 'type'],
            order: [['scheduledAt', 'ASC']],
            limit: 5,
          }),
          db.Decision.count({ where: { status: { [Op.in]: ['pending', 'in_progress'] } } }),
        ]);
        out.meetings = { upcoming, pendingDecisions };
      })()
    );
  }

  out.unreadNotifications = await db.Notification.count({ where: { userId: user.id, isRead: false } });
  await Promise.all(tasks);

  // Institutional KPIs (derived from available sections)
  out.kpis = {
    budgetExecution: out.finance ? out.finance.executionRate : null,
    projectProgress: out.programs ? out.programs.avgProgress : null,
    taskCompletion: out.tasks ? out.tasks.completionRate : null,
    indicatorAchievement: out.meal ? out.meal.avgAchievement : null,
    beneficiaryReach:
      out.programs && out.programs.beneficiariesTarget
        ? Math.round((out.programs.beneficiariesReached / out.programs.beneficiariesTarget) * 100)
        : null,
  };
  return out;
}

module.exports = { buildDashboard, countBy };
