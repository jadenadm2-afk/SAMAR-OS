'use strict';
const express = require('express');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('../services/audit.service');
const svc = require('../services/approval.service');
const { requirePermission } = require('../middleware/auth');
const { badRequest, forbidden, notFound } = require('../utils/errors');

const router = express.Router();
const USER_ATTRS = ['id', 'fullName', 'email'];
const manage = requirePermission('approvals:update');

/* ------------------------------ workflows ------------------------------ */
const stepSchema = z.object({
  nameAr: z.string().min(1).max(150),
  nameEn: z.string().min(1).max(150),
  approverType: z.enum(['role', 'permission', 'user']),
  approverRef: z.string().min(1).max(120),
  minAmount: z.number().nonnegative().nullable().optional(),
  maxAmount: z.number().nonnegative().nullable().optional(),
  requireSod: z.boolean().optional(),
}).refine((s) => s.minAmount == null || s.maxAmount == null || s.minAmount <= s.maxAmount, { message: 'minAmount must be <= maxAmount' });

const workflowSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/).min(2).max(60),
  nameAr: z.string().min(1).max(150),
  nameEn: z.string().min(1).max(150),
  description: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  uniqueApprovers: z.boolean().optional(),
  steps: z.array(stepSchema).min(1).max(12),
});

const withSteps = { model: db.ApprovalWorkflowStep, as: 'steps' };
const sortSteps = (wf) => {
  const j = wf.toJSON();
  j.steps.sort((a, b) => a.stepOrder - b.stepOrder);
  return j;
};

async function validateApprovers(steps) {
  for (const s of steps) {
    if (s.approverType === 'role' && !(await db.Role.findOne({ where: { key: s.approverRef } }))) throw badRequest(`Unknown role: ${s.approverRef}`);
    if (s.approverType === 'permission' && !(await db.Permission.findOne({ where: { key: s.approverRef } }))) throw badRequest(`Unknown permission: ${s.approverRef}`);
    if (s.approverType === 'user' && !(await db.User.findByPk(s.approverRef))) throw badRequest(`Unknown user: ${s.approverRef}`);
  }
}

async function saveSteps(workflowId, steps, t) {
  await db.ApprovalWorkflowStep.destroy({ where: { workflowId }, transaction: t });
  await db.ApprovalWorkflowStep.bulkCreate(
    steps.map((s, i) => ({ ...s, workflowId, stepOrder: i + 1, minAmount: s.minAmount ?? null, maxAmount: s.maxAmount ?? null, requireSod: s.requireSod ?? true })),
    { transaction: t }
  );
}

router.get('/workflows', async (req, res) => {
  const where = req.user.permissions.has('approvals:update') ? {} : { isActive: true };
  const rows = await db.ApprovalWorkflow.findAll({ where, include: [withSteps], order: [['key', 'ASC']] });
  res.json({ data: rows.map(sortSteps) });
});

router.post('/workflows', manage, async (req, res) => {
  const data = workflowSchema.parse(req.body);
  await validateApprovers(data.steps);
  const wf = await db.sequelize.transaction(async (t) => {
    const created = await db.ApprovalWorkflow.create({ ...data, updatedById: req.user.id }, { transaction: t });
    await saveSteps(created.id, data.steps, t);
    await audit.log(req, 'create', 'ApprovalWorkflow', created.id, { key: data.key }, { transaction: t });
    return created;
  });
  res.status(201).json({ data: sortSteps(await db.ApprovalWorkflow.findByPk(wf.id, { include: [withSteps] })) });
});

router.put('/workflows/:id', manage, async (req, res) => {
  const data = workflowSchema.partial({ key: true }).parse(req.body);
  const wf = await db.ApprovalWorkflow.findByPk(req.params.id);
  if (!wf) throw notFound();
  if (data.steps) await validateApprovers(data.steps);
  await db.sequelize.transaction(async (t) => {
    const { steps, key, ...rest } = data;
    await wf.update({ ...rest, updatedById: req.user.id }, { transaction: t });
    if (steps) await saveSteps(wf.id, steps, t); // pending requests keep their frozen steps
    await audit.log(req, 'update', 'ApprovalWorkflow', wf.id, { key: wf.key, steps: !!steps }, { transaction: t });
  });
  res.json({ data: sortSteps(await db.ApprovalWorkflow.findByPk(wf.id, { include: [withSteps] })) });
});

router.delete('/workflows/:id', manage, async (req, res) => {
  const wf = await db.ApprovalWorkflow.findByPk(req.params.id);
  if (!wf) throw notFound();
  const used = await db.ApprovalRequest.count({ where: { workflowId: wf.id } });
  if (used) {
    await wf.update({ isActive: false }); // keep history; deactivate instead of deleting
  } else {
    await db.ApprovalWorkflowStep.destroy({ where: { workflowId: wf.id } });
    await wf.destroy();
  }
  await audit.log(req, 'delete', 'ApprovalWorkflow', wf.id, { deactivatedOnly: used > 0 });
  res.json({ success: true, deactivated: used > 0 });
});

/* ------------------------------ delegations ----------------------------- */
const delegationSchema = z.object({
  fromUserId: z.string().uuid().optional(),
  toUserId: z.string().uuid(),
  workflowId: z.string().uuid().nullable().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().max(255).nullable().optional(),
}).refine((d) => d.startDate <= d.endDate, { message: 'startDate must be <= endDate' });

router.get('/delegations', async (req, res) => {
  const canAll = req.user.permissions.has('approvals:update');
  const where = canAll && req.query.all === 'true' ? {} : { [Op.or]: [{ fromUserId: req.user.id }, { toUserId: req.user.id }] };
  const rows = await db.ApprovalDelegation.findAll({
    where, order: [['startDate', 'DESC']],
    include: [{ model: db.User, as: 'fromUser', attributes: USER_ATTRS }, { model: db.User, as: 'toUser', attributes: USER_ATTRS }],
  });
  res.json({ data: rows });
});

router.post('/delegations', async (req, res) => {
  const data = delegationSchema.parse(req.body);
  const fromUserId = data.fromUserId || req.user.id;
  if (fromUserId !== req.user.id && !req.user.permissions.has('approvals:update')) throw forbidden();
  if (fromUserId === data.toUserId) throw badRequest('Cannot delegate to yourself');
  if (!(await db.User.findOne({ where: { id: data.toUserId, isActive: true } }))) throw badRequest('Target user not found');
  const row = await db.ApprovalDelegation.create({ ...data, fromUserId, workflowId: data.workflowId || null, createdById: req.user.id });
  await audit.log(req, 'delegate', 'ApprovalDelegation', row.id, { fromUserId, toUserId: data.toUserId, startDate: data.startDate, endDate: data.endDate });
  res.status(201).json({ data: row });
});

router.delete('/delegations/:id', async (req, res) => {
  const row = await db.ApprovalDelegation.findByPk(req.params.id);
  if (!row) throw notFound();
  if (row.fromUserId !== req.user.id && !req.user.permissions.has('approvals:update')) throw forbidden();
  await row.update({ isActive: false });
  await audit.log(req, 'revoke', 'ApprovalDelegation', row.id, {});
  res.json({ success: true });
});

/* ------------------------------ requests -------------------------------- */
const include = [
  { model: db.User, as: 'requester', attributes: USER_ATTRS },
  { model: db.ApprovalWorkflow, as: 'workflow', attributes: ['id', 'key', 'nameAr', 'nameEn'] },
];

router.get('/inbox', async (req, res) => {
  res.json({ data: await svc.inbox(req.user) });
});
router.get('/inbox/count', async (req, res) => {
  res.json({ data: { count: (await svc.inbox(req.user)).length } });
});

router.get('/mine', async (req, res) => {
  const rows = await db.ApprovalRequest.findAll({ where: { requesterId: req.user.id }, include, order: [['createdAt', 'DESC']], limit: 200 });
  res.json({ data: rows });
});

router.get('/', requirePermission('approvals:view'), async (req, res) => {
  const where = {};
  ['status', 'entityType'].forEach((f) => { if (req.query[f]) where[f] = req.query[f]; });
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const limit = Math.min(parseInt(req.query.limit || '25', 10), 100);
  const { rows, count } = await db.ApprovalRequest.findAndCountAll({ where, include, order: [['createdAt', 'DESC']], limit, offset: (page - 1) * limit });
  res.json({ data: rows, meta: { total: count, page, limit } });
});

router.post('/', async (req, res) => {
  const body = z.object({
    entityType: z.string().min(1).max(60),
    entityId: z.string().min(1).max(64),
    title: z.string().min(2).max(250),
    amount: z.number().nonnegative().nullable().optional(),
    currency: z.string().length(3).nullable().optional(),
    officeId: z.string().uuid().nullable().optional(),
    payload: z.record(z.any()).nullable().optional(),
  }).parse(req.body);
  const request = await svc.submit(req, body);
  res.status(201).json({ data: request });
});

router.get('/:id', async (req, res) => {
  const request = await db.ApprovalRequest.findByPk(req.params.id, {
    include: [
      ...include,
      { model: db.ApprovalAction, as: 'actions', include: [
        { model: db.User, as: 'actor', attributes: USER_ATTRS },
        { model: db.User, as: 'toUser', attributes: USER_ATTRS },
        { model: db.User, as: 'onBehalfOf', attributes: USER_ATTRS },
      ] },
    ],
    order: [[{ model: db.ApprovalAction, as: 'actions' }, 'createdAt', 'ASC']],
  });
  if (!request) throw notFound();
  const actor = request.status === 'pending' ? await svc.resolveActor(req.user, request) : { ok: false };
  const isParticipant = request.requesterId === req.user.id || request.actions.some((a) => a.actorId === req.user.id);
  if (!isParticipant && !actor.ok && !req.user.permissions.has('approvals:view')) throw notFound();
  const step = request.steps[request.currentStep];
  const sodBlocked = actor.ok && step && step.requireSod && request.requesterId === req.user.id;
  const json = request.toJSON();
  json.canAct = actor.ok && !sodBlocked;
  json.canCancel = ['pending', 'returned'].includes(request.status)
    && (request.requesterId === req.user.id || req.user.permissions.has('approvals:update'));
  json.canResubmit = request.status === 'returned' && request.requesterId === req.user.id;
  res.json({ data: json });
});

const bodySchema = z.object({
  comment: z.string().max(2000).optional(),
  toUserId: z.string().uuid().optional(),
  title: z.string().max(250).optional(),
  amount: z.number().nonnegative().nullable().optional(),
  payload: z.record(z.any()).nullable().optional(),
}).passthrough();

['approve', 'reject', 'return', 'delegate', 'cancel', 'resubmit'].forEach((action) => {
  router.post(`/:id/${action}`, async (req, res) => {
    const request = await svc.act(req, req.params.id, action, bodySchema.parse(req.body || {}));
    res.json({ data: request });
  });
});

module.exports = router;
