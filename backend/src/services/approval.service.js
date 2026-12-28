'use strict';
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('./audit.service');
const { notifyUsers, usersWithPermission } = require('./notification.service');
const { nextReference } = require('../utils/reference');
const { loadUserContext } = require('../middleware/auth');
const { AppError, badRequest, forbidden, notFound, conflict } = require('../utils/errors');

/**
 * Central, configurable, sequential approval engine (SRD §37 / §40).
 * - A workflow is an ordered list of steps; each step names who may approve (role | permission | user)
 *   and may be limited to an amount range (so financial limits live in data, not in code).
 * - A request freezes the applicable steps + payload snapshot at submission time.
 * - Rules: no skipping steps, no self-approval (segregation of duties), optional unique approvers,
 *   delegation (standing or one-off), return-for-modification, cancel, complete action history.
 */

const FINAL = new Set(['approved', 'rejected', 'cancelled']);
const handlers = {};

/** Let a module react to the outcome: registerHandler('purchase_request', { onApproved, onRejected, onReturned, onCancelled }) */
function registerHandler(entityType, h) {
  handlers[entityType] = h;
}
async function fire(request, event, t, req) {
  const h = handlers[request.entityType];
  if (h && typeof h[event] === 'function') await h[event](request, t, req);
}

const today = () => new Date().toISOString().slice(0, 10);

/* ------------------------------ matching ------------------------------ */
function matchesStep(ctx, step) {
  if (!ctx || !step) return false;
  if (step.approverType === 'user') return ctx.id === step.approverRef;
  if (step.approverType === 'role') return (ctx.roles || []).includes(step.approverRef);
  if (step.approverType === 'permission') return ctx.permissions.has(step.approverRef);
  return false;
}

async function loadDelegators(userId, workflowId) {
  const rows = await db.ApprovalDelegation.findAll({
    where: {
      toUserId: userId,
      isActive: true,
      startDate: { [Op.lte]: today() },
      endDate: { [Op.gte]: today() },
      [Op.or]: [{ workflowId: null }, ...(workflowId ? [{ workflowId }] : [])],
    },
  });
  const out = [];
  for (const r of rows) {
    // eslint-disable-next-line no-await-in-loop
    const ctx = await loadUserContext(r.fromUserId);
    if (ctx && ctx.isActive) out.push({ ctx, workflowId: r.workflowId });
  }
  return out;
}

/** Can this user act on the request's current step? Returns { ok, onBehalfOfId }. */
async function resolveActor(userCtx, request, delegators) {
  const step = request.steps[request.currentStep];
  if (!step) return { ok: false };
  if (matchesStep(userCtx, step)) return { ok: true, onBehalfOfId: null };
  if (request.delegatedToId && request.delegatedToId === userCtx.id) return { ok: true, onBehalfOfId: null };
  const list = delegators || (await loadDelegators(userCtx.id, request.workflowId));
  const hit = list.find((d) => (!d.workflowId || d.workflowId === request.workflowId) && matchesStep(d.ctx, step));
  return hit ? { ok: true, onBehalfOfId: hit.ctx.id } : { ok: false };
}

async function previousApprovers(requestId, t) {
  const rows = await db.ApprovalAction.findAll({ where: { requestId, action: 'approve' }, attributes: ['actorId', 'onBehalfOfId'], transaction: t });
  return new Set(rows.flatMap((r) => [r.actorId, r.onBehalfOfId]).filter(Boolean));
}

/** Throws if the segregation-of-duties / unique-approver rules forbid this actor. */
async function assertDutiesSeparated(request, workflow, userCtx, onBehalfOfId, t) {
  const step = request.steps[request.currentStep];
  const ids = [userCtx.id, onBehalfOfId].filter(Boolean);
  if (step.requireSod && request.requesterId && ids.includes(request.requesterId)) {
    throw forbidden('Segregation of duties: you cannot approve your own request');
  }
  if (!workflow || workflow.uniqueApprovers) {
    const prev = await previousApprovers(request.id, t);
    if (ids.some((i) => prev.has(i))) throw forbidden('The same person cannot approve more than one stage of this request');
  }
}

/** Active users who may act on a step (including their active delegates). */
async function approverIdsForStep(step, workflowId, t) {
  let ids = [];
  if (step.approverType === 'user') ids = [step.approverRef];
  else if (step.approverType === 'permission') ids = await usersWithPermission(step.approverRef, { transaction: t });
  else if (step.approverType === 'role') {
    const users = await db.User.findAll({
      where: { isActive: true },
      attributes: ['id'],
      include: [{ model: db.Role, as: 'roles', attributes: [], where: { key: step.approverRef }, through: { attributes: [] }, required: true }],
      transaction: t,
    });
    ids = users.map((u) => u.id);
  }
  if (ids.length) {
    const dels = await db.ApprovalDelegation.findAll({
      where: {
        fromUserId: ids, isActive: true, startDate: { [Op.lte]: today() }, endDate: { [Op.gte]: today() },
        [Op.or]: [{ workflowId: null }, ...(workflowId ? [{ workflowId }] : [])],
      },
      transaction: t,
    });
    ids = [...ids, ...dels.map((d) => d.toUserId)];
  }
  return [...new Set(ids)];
}

async function notifyStep(request, t) {
  const step = request.steps[request.currentStep];
  if (!step) return;
  const ids = (await approverIdsForStep(step, request.workflowId, t)).filter((i) => i !== request.requesterId);
  await notifyUsers(ids, {
    type: 'approval.pending',
    titleAr: 'طلب اعتماد بانتظار إجراءك',
    titleEn: 'An approval request awaits your action',
    body: `${request.referenceNumber} - ${request.title}`,
    link: `/approvals?id=${request.id}`,
    entity: 'ApprovalRequest',
    entityId: request.id,
  }, { transaction: t });
}

async function notifyRequester(request, type, titleAr, titleEn, t) {
  if (!request.requesterId) return;
  await notifyUsers([request.requesterId], {
    type, titleAr, titleEn, body: `${request.referenceNumber} - ${request.title}`,
    link: `/approvals?id=${request.id}`, entity: 'ApprovalRequest', entityId: request.id,
  }, { transaction: t });
}

/* ------------------------------ workflow ------------------------------ */
function applicableSteps(workflow, amount) {
  const a = amount === null || amount === undefined ? 0 : Number(amount);
  return [...workflow.steps]
    .sort((x, y) => x.stepOrder - y.stepOrder)
    .filter((s) => (s.minAmount === null || s.minAmount === undefined || a >= Number(s.minAmount))
      && (s.maxAmount === null || s.maxAmount === undefined || a <= Number(s.maxAmount)))
    .map((s) => ({
      stepOrder: s.stepOrder, nameAr: s.nameAr, nameEn: s.nameEn, approverType: s.approverType,
      approverRef: s.approverRef, requireSod: s.requireSod,
    }));
}

async function findWorkflow(key, t) {
  const wf = await db.ApprovalWorkflow.findOne({
    where: { key, isActive: true },
    include: [{ model: db.ApprovalWorkflowStep, as: 'steps' }],
    transaction: t,
  });
  if (!wf) throw new AppError(422, `No active approval workflow is configured for "${key}"`, 'NO_WORKFLOW');
  return wf;
}

/** Submit an entity for approval. */
async function submit(req, { entityType, entityId, title, amount, currency, officeId, payload }) {
  return db.sequelize.transaction(async (t) => {
    const wf = await findWorkflow(entityType, t);
    const steps = applicableSteps(wf, amount);
    if (!steps.length) throw new AppError(422, 'The workflow has no stage applicable to this amount', 'NO_STEPS');
    const open = await db.ApprovalRequest.count({
      where: { entityType, entityId: String(entityId), status: { [Op.in]: ['pending', 'returned'] } },
      transaction: t,
    });
    if (open) throw conflict('This record already has an open approval request');
    const request = await db.ApprovalRequest.create({
      referenceNumber: await nextReference('APR', { transaction: t }),
      workflowId: wf.id, entityType, entityId: String(entityId), title,
      requesterId: req.user.id, officeId: officeId || req.user.officeId || null,
      amount: amount ?? null, currency: currency || null, status: 'pending', currentStep: 0,
      steps, snapshot: payload || null, submittedAt: new Date(),
    }, { transaction: t });
    await db.ApprovalAction.create({ requestId: request.id, stepIndex: null, action: 'submit', actorId: req.user.id }, { transaction: t });
    await audit.log(req, 'submit', 'ApprovalRequest', request.id, { entityType, entityId }, { transaction: t });
    await notifyStep(request, t);
    return request;
  });
}

const needComment = (c) => {
  if (!c || String(c).trim().length < 3) throw badRequest('A comment / reason is required');
};

/** Perform an action on a request: approve | reject | return | delegate | cancel | resubmit. */
async function act(req, requestId, action, body = {}) {
  return db.sequelize.transaction(async (t) => {
    const request = await db.ApprovalRequest.findByPk(requestId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!request) throw notFound('Approval request not found');
    const workflow = request.workflowId ? await db.ApprovalWorkflow.findByPk(request.workflowId, { transaction: t }) : null;
    const user = req.user;
    const log = (extra = {}) => db.ApprovalAction.create({
      requestId: request.id, stepIndex: request.currentStep, action, actorId: user.id, comment: body.comment || null, ...extra,
    }, { transaction: t });
    const before = { status: request.status, currentStep: request.currentStep };
    const done = async () => {
      await audit.log(req, action, 'ApprovalRequest', request.id, { before, after: { status: request.status, currentStep: request.currentStep } }, { transaction: t });
      return request;
    };

    if (action === 'cancel') {
      if (!['pending', 'returned'].includes(request.status)) throw conflict(`Cannot cancel a ${request.status} request`);
      if (request.requesterId !== user.id && !user.permissions.has('approvals:update')) throw forbidden();
      await request.update({ status: 'cancelled', completedAt: new Date() }, { transaction: t });
      await log({ stepIndex: null });
      await fire(request, 'onCancelled', t, req);
      return done();
    }

    if (action === 'resubmit') {
      if (request.status !== 'returned') throw conflict('Only a returned request can be resubmitted');
      if (request.requesterId !== user.id) throw forbidden('Only the requester can resubmit');
      const wf = await findWorkflow(workflow ? workflow.key : request.entityType, t);
      const amount = body.amount !== undefined ? body.amount : request.amount;
      const steps = applicableSteps(wf, amount);
      if (!steps.length) throw new AppError(422, 'The workflow has no stage applicable to this amount', 'NO_STEPS');
      await request.update({
        status: 'pending', currentStep: 0, steps, amount, delegatedToId: null,
        title: body.title || request.title, snapshot: body.payload || request.snapshot, completedAt: null,
      }, { transaction: t });
      await log({ stepIndex: null });
      await notifyStep(request, t);
      return done();
    }

    if (!['approve', 'reject', 'return', 'delegate'].includes(action)) throw badRequest('Unknown action');
    if (request.status !== 'pending') throw conflict(`Request is ${request.status}`);
    const actor = await resolveActor(user, request);
    if (!actor.ok) throw forbidden('You are not an authorized approver for the current stage');
    await assertDutiesSeparated(request, workflow, user, actor.onBehalfOfId, t);
    const extra = { onBehalfOfId: actor.onBehalfOfId };

    if (action === 'delegate') {
      if (!body.toUserId) throw badRequest('toUserId is required');
      if (body.toUserId === request.requesterId) throw badRequest('Cannot delegate to the requester');
      const target = await db.User.findOne({ where: { id: body.toUserId, isActive: true }, transaction: t });
      if (!target) throw badRequest('Target user not found');
      await request.update({ delegatedToId: target.id }, { transaction: t });
      await log({ ...extra, toUserId: target.id });
      await notifyUsers([target.id], {
        type: 'approval.pending', titleAr: 'تم تفويضك لاعتماد طلب', titleEn: 'An approval was delegated to you',
        body: `${request.referenceNumber} - ${request.title}`, link: `/approvals?id=${request.id}`,
        entity: 'ApprovalRequest', entityId: request.id,
      }, { transaction: t });
      return done();
    }

    if (action === 'reject' || action === 'return') needComment(body.comment);

    if (action === 'approve') {
      await log(extra);
      if (request.currentStep + 1 < request.steps.length) {
        await request.update({ currentStep: request.currentStep + 1, delegatedToId: null }, { transaction: t });
        await notifyStep(request, t);
      } else {
        await request.update({ status: 'approved', completedAt: new Date(), delegatedToId: null }, { transaction: t });
        await notifyRequester(request, 'approval.approved', 'تم اعتماد طلبك', 'Your request was approved', t);
        await fire(request, 'onApproved', t, req);
      }
      return done();
    }
    if (action === 'reject') {
      await log(extra);
      await request.update({ status: 'rejected', completedAt: new Date(), delegatedToId: null }, { transaction: t });
      await notifyRequester(request, 'approval.rejected', 'تم رفض طلبك', 'Your request was rejected', t);
      await fire(request, 'onRejected', t, req);
      return done();
    }
    // return for modification
    await log(extra);
    await request.update({ status: 'returned', delegatedToId: null }, { transaction: t });
    await notifyRequester(request, 'approval.returned', 'أُعيد طلبك للتعديل', 'Your request was returned for modification', t);
    await fire(request, 'onReturned', t, req);
    return done();
  });
}

/** Pending requests that the user can act on right now (respects SoD and delegations). */
async function inbox(userCtx) {
  const pending = await db.ApprovalRequest.findAll({
    where: { status: 'pending' }, order: [['submittedAt', 'ASC']], limit: 500,
    include: [{ model: db.User, as: 'requester', attributes: ['id', 'fullName'] }],
  });
  const delegators = await loadDelegators(userCtx.id, null);
  const out = [];
  for (const r of pending) {
    // eslint-disable-next-line no-await-in-loop
    const actor = await resolveActor(userCtx, r, delegators);
    if (!actor.ok) continue;
    const step = r.steps[r.currentStep];
    const ids = [userCtx.id, actor.onBehalfOfId].filter(Boolean);
    if (step.requireSod && ids.includes(r.requesterId)) continue;
    out.push(r);
  }
  return out;
}

/** Default one-stage workflows per supported request type; administrators can edit them. */
const DEFAULT_WORKFLOWS = [
  ['purchase_request', 'طلب شراء', 'Purchase request', 'procurement:approve'],
  ['expense', 'مصروف', 'Expense', 'finance:approve'],
  ['payment', 'دفعة', 'Payment', 'finance:approve'],
  ['advance', 'سلفة', 'Advance', 'finance:approve'],
  ['leave', 'إجازة', 'Leave request', 'hr:approve'],
  ['recruitment', 'توظيف', 'Recruitment', 'hr:approve'],
  ['payroll', 'مسير رواتب', 'Payroll', 'hr:approve'],
  ['travel', 'طلب سفر', 'Travel request', 'hr:approve'],
  ['contract', 'عقد', 'Contract', 'documents:approve'],
  ['document', 'مستند', 'Document', 'documents:approve'],
  ['correspondence', 'مراسلة', 'Correspondence', 'documents:approve'],
  ['work_plan', 'خطة عمل', 'Work plan', 'programs:approve'],
  ['report', 'تقرير', 'Report', 'programs:approve'],
];

async function ensureDefaultWorkflows() {
  for (const [key, nameAr, nameEn, perm] of DEFAULT_WORKFLOWS) {
    // eslint-disable-next-line no-await-in-loop
    const [wf, created] = await db.ApprovalWorkflow.findOrCreate({ where: { key }, defaults: { key, nameAr, nameEn } });
    if (created) {
      // eslint-disable-next-line no-await-in-loop
      await db.ApprovalWorkflowStep.create({
        workflowId: wf.id, stepOrder: 1, nameAr: 'الاعتماد', nameEn: 'Approval', approverType: 'permission', approverRef: perm,
      });
    }
  }
}

module.exports = {
  submit, act, inbox, resolveActor, loadDelegators, registerHandler, ensureDefaultWorkflows, matchesStep, applicableSteps, FINAL,
};
