'use strict';
const express = require('express');
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('../services/audit.service');
const enums = require('../config/enums');
const { MODULES, ACTION_LABELS } = require('../config/permissions');
const { requirePermission } = require('../middleware/auth');
const { buildWorkbook } = require('../utils/excel');
const { notFound, forbidden } = require('../utils/errors');

/* ------------------------------ meta ----------------------------- */
const metaRouter = express.Router();
metaRouter.get('/', (req, res) => {
  res.json({ data: { enums, modules: MODULES, actionLabels: ACTION_LABELS } });
});

/* -------------------------- notifications ------------------------ */
const notificationsRouter = express.Router();

notificationsRouter.get('/', async (req, res) => {
  const where = { userId: req.user.id };
  if (req.query.unread === 'true') where.isRead = false;
  const limit = Math.min(parseInt(req.query.limit || '30', 10), 100);
  const [rows, unread] = await Promise.all([
    db.Notification.findAll({ where, order: [['createdAt', 'DESC']], limit }),
    db.Notification.count({ where: { userId: req.user.id, isRead: false } }),
  ]);
  res.json({ data: rows, meta: { unread } });
});

notificationsRouter.get('/unread-count', async (req, res) => {
  res.json({ data: { count: await db.Notification.count({ where: { userId: req.user.id, isRead: false } }) } });
});

notificationsRouter.post('/read-all', async (req, res) => {
  await db.Notification.update({ isRead: true, readAt: new Date() }, { where: { userId: req.user.id, isRead: false } });
  res.json({ success: true });
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  const n = await db.Notification.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!n) throw notFound();
  await n.update({ isRead: true, readAt: new Date() });
  res.json({ data: n });
});

/* ---------------------------- audit logs ------------------------- */
const auditRouter = express.Router();

function auditWhere(req) {
  const where = {};
  ['userId', 'action', 'entity', 'entityId'].forEach((f) => {
    if (req.query[f]) where[f] = req.query[f];
  });
  if (req.query.dateFrom || req.query.dateTo) {
    where.createdAt = {};
    if (req.query.dateFrom) where.createdAt[Op.gte] = new Date(req.query.dateFrom);
    if (req.query.dateTo) where.createdAt[Op.lte] = new Date(`${req.query.dateTo}T23:59:59Z`);
  }
  // PSEA-related audit entries are only visible to PSEA staff.
  if (!req.user.can('psea:view')) where.isSensitive = false;
  return where;
}

auditRouter.get('/', requirePermission('audit:view'), async (req, res) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize || '50', 10), 1), 200);
  const { rows, count } = await db.AuditLog.findAndCountAll({
    where: auditWhere(req),
    include: [{ model: db.User, as: 'user', attributes: ['id', 'fullName', 'email'], paranoid: false }],
    order: [['createdAt', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  res.json({ data: rows, meta: { page, pageSize, total: count } });
});

auditRouter.get('/export', requirePermission('audit:export'), async (req, res) => {
  const rows = await db.AuditLog.findAll({
    where: auditWhere(req),
    include: [{ model: db.User, as: 'user', attributes: ['id', 'fullName', 'email'], paranoid: false }],
    order: [['createdAt', 'DESC']],
    limit: 20000,
  });
  await audit.log(req, 'export', 'AuditLog', null, { count: rows.length });
  const ar = req.query.lang !== 'en';
  const wb = await buildWorkbook({
    sheetName: 'AuditLogs',
    title: ar ? 'سجل التدقيق' : 'Audit Logs',
    rtl: ar,
    rows: rows.map((r) => r.toJSON()),
    columns: [
      { key: 'createdAt', title: ar ? 'التاريخ' : 'Date' },
      { key: 'user.fullName', title: ar ? 'المستخدم' : 'User' },
      { key: 'action', title: ar ? 'العملية' : 'Action' },
      { key: 'entity', title: ar ? 'الكيان' : 'Entity' },
      { key: 'entityId', title: ar ? 'المعرف' : 'Entity ID' },
      { key: 'ip', title: 'IP' },
      { key: 'changes', title: ar ? 'التغييرات' : 'Changes' },
    ],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-logs.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

/* ------------------------------ lookup --------------------------- */
/**
 * Lightweight id/label lists for dropdowns. `perms` = any-of permissions required
 * (null = any authenticated user; only non-sensitive name fields are returned).
 */
const LOOKUPS = {
  users: { model: 'User', label: ['fullName'], search: ['fullName', 'email'], where: { isActive: true }, extra: ['email'] },
  offices: { model: 'Office', label: ['nameAr', 'nameEn'], search: ['nameAr', 'nameEn', 'code'] },
  departments: { model: 'Department', label: ['nameAr', 'nameEn'], search: ['nameAr', 'nameEn', 'code'] },
  'org-units': { model: 'OrganizationUnit', label: ['nameAr', 'nameEn'], search: ['nameAr', 'nameEn'] },
  programs: { model: 'Program', label: ['nameAr', 'nameEn'], code: 'code', search: ['nameAr', 'nameEn', 'code'] },
  projects: { model: 'Project', label: ['nameAr', 'nameEn'], code: 'code', search: ['nameAr', 'nameEn', 'code'], filters: ['programId', 'donorId', 'officeId'] },
  activities: { model: 'Activity', label: ['nameAr', 'nameEn'], code: 'code', search: ['nameAr', 'nameEn', 'code'], filters: ['projectId'] },
  donors: { model: 'Donor', label: ['nameAr', 'name'], search: ['name', 'nameAr'] },
  partners: { model: 'Partner', label: ['nameAr', 'name'], search: ['name', 'nameAr'] },
  suppliers: { model: 'Supplier', label: ['name'], search: ['name'], where: { status: { [Op.ne]: 'blacklisted' } } },
  employees: { model: 'Employee', label: ['fullNameAr', 'fullNameEn'], code: 'employeeNumber', search: ['fullNameAr', 'fullNameEn', 'employeeNumber'], filters: ['officeId', 'departmentId'] },
  budgets: { model: 'Budget', label: ['name'], code: 'code', search: ['name', 'code'], perms: ['finance:view'], filters: ['projectId', 'status'] },
  'budget-lines': { model: 'BudgetLine', label: ['description'], code: 'code', search: ['description', 'code'], perms: ['finance:view', 'procurement:view'], filters: ['budgetId'] },
  'inventory-items': { model: 'InventoryItem', label: ['nameAr', 'nameEn'], code: 'code', search: ['nameAr', 'nameEn', 'code'], perms: ['inventory:view', 'procurement:view'], extra: ['unit', 'quantity'] },
  indicators: { model: 'Indicator', label: ['nameAr', 'nameEn'], code: 'code', search: ['nameAr', 'nameEn', 'code'], perms: ['meal:view'], filters: ['projectId'] },
  meetings: { model: 'Meeting', label: ['title'], search: ['title'], perms: ['meetings:view'] },
  'purchase-requests': { model: 'PurchaseRequest', label: ['title'], code: 'reference', search: ['title', 'reference'], perms: ['procurement:view'], filters: ['status'] },
  'purchase-orders': { model: 'PurchaseOrder', label: ['reference'], search: ['reference'], perms: ['procurement:view', 'finance:view'], filters: ['status', 'supplierId'] },
  quotations: { model: 'Quotation', label: ['quotationNumber'], search: ['quotationNumber'], perms: ['procurement:view'], filters: ['purchaseRequestId'] },
  agreements: { model: 'Agreement', label: ['title'], code: 'reference', search: ['title', 'reference'], perms: ['partners:view'] },
  roles: { model: 'Role', label: ['nameAr', 'nameEn'], search: ['nameAr', 'nameEn', 'key'], perms: ['users:view', 'roles:view'] },
  complaints: { model: 'Complaint', label: ['referenceCode'], search: ['referenceCode'], perms: ['psea:view'] },
  cases: { model: 'Case', label: ['title'], code: 'caseNumber', search: ['caseNumber', 'title'], perms: ['psea:approve'] },
};

const lookupRouter = express.Router();
lookupRouter.get('/:resource', async (req, res) => {
  const def = LOOKUPS[req.params.resource];
  if (!def) throw notFound('Unknown lookup');
  if (def.perms && !def.perms.some((p) => req.user.can(p))) throw forbidden();
  const model = db[def.model];
  const attrs = ['id', ...def.label, ...(def.code ? [def.code] : []), ...(def.extra || [])];
  const where = { ...(def.where || {}) };
  if (req.query.ids) {
    where.id = String(req.query.ids).split(',').slice(0, 200);
  } else if (req.query.q) {
    const term = `%${String(req.query.q).slice(0, 100)}%`;
    where[Op.or] = def.search.map((f) => ({ [f]: { [Op.iLike]: term } }));
  }
  (def.filters || []).forEach((f) => {
    if (req.query[f]) where[f] = req.query[f];
  });
  const rows = await model.findAll({
    where,
    attributes: [...new Set(attrs)],
    order: [[def.code || def.label[0], 'ASC']],
    limit: Math.min(parseInt(req.query.limit || '50', 10), 500),
  });
  res.json({
    data: rows.map((r) => {
      const labelAr = r[def.label[0]] || r[def.label[1]];
      const labelEn = r[def.label[1]] || r[def.label[0]];
      const prefix = def.code && r[def.code] ? `${r[def.code]} — ` : '';
      const out = { value: r.id, label: `${prefix}${labelAr}`, labelEn: `${prefix}${labelEn}` };
      (def.extra || []).forEach((e) => {
        out[e] = r[e];
      });
      return out;
    }),
  });
});

module.exports = { metaRouter, notificationsRouter, auditRouter, lookupRouter, LOOKUPS };
