'use strict';
const express = require('express');
const { z } = require('zod');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { addTransition, reasonSchema, noteSchema } = require('../services/workflow.service');
const { notifyPermission, notifyUsers } = require('../services/notification.service');
const { nextReference } = require('../utils/reference');
const { AppError, badRequest } = require('../utils/errors');
const { USR, OFF, PROJ, ORG, EMP } = require('./_refs');

const router = express.Router();

/* ---------------------------- helpers ---------------------------- */

async function assertBudgetLineMatchesProject(budgetLineId, projectId, t) {
  if (!budgetLineId) return null;
  const line = await db.BudgetLine.findByPk(budgetLineId, {
    include: [{ model: db.Budget, as: 'budget', attributes: ['id', 'projectId', 'status'] }],
    transaction: t,
  });
  if (!line) throw badRequest('Budget line not found');
  if (projectId && line.budget.projectId && line.budget.projectId !== projectId) {
    throw badRequest('Budget line does not belong to the selected project');
  }
  return line;
}

async function recomputeBudgetTotal(budgetId, t) {
  const total = (await db.BudgetLine.sum('plannedAmount', { where: { budgetId }, transaction: t })) || 0;
  await db.Budget.update({ totalAmount: total }, { where: { id: budgetId }, transaction: t });
}

async function adjustSpent(budgetLineId, delta, t) {
  if (!budgetLineId || !delta) return;
  await db.BudgetLine.increment({ spentAmount: delta }, { where: { id: budgetLineId }, transaction: t });
}

const submittedNotice = (entity, titleAr, titleEn, link) => async (record, req, t) => {
  await notifyPermission(
    'finance:approve',
    { type: `${entity.toLowerCase()}.submitted`, titleAr, titleEn, link, entity, entityId: record.id },
    { officeId: record.officeId, excludeUserId: req.user.id, transaction: t }
  );
};

const decisionNotice = (entity, link, approved) => async (record, req, t) => {
  await notifyUsers(
    [record.createdById],
    {
      type: `${entity.toLowerCase()}.${approved ? 'approved' : 'rejected'}`,
      titleAr: approved ? `تم اعتماد ${record.reference || ''}` : `تم رفض ${record.reference || ''}`,
      titleEn: approved ? `${record.reference || entity} approved` : `${record.reference || entity} rejected`,
      link,
      entity,
      entityId: record.id,
    },
    { transaction: t }
  );
};

/* ---------------------------- budgets ---------------------------- */

router.use(
  '/budgets',
  createResourceRouter({
    name: 'Budget',
    model: db.Budget,
    module: 'finance',
    searchFields: ['code', 'name'],
    filterFields: ['type', 'fiscalYear', 'projectId', 'officeId', 'status'],
    scope: { office: 'officeId', own: ['createdById'] },
    readOnly: ['status', 'approvedById', 'approvedAt', 'totalAmount'],
    isLocked: (r) => ['approved', 'closed'].includes(r.status),
    include: [ref(db.Project, 'project', PROJ), ref(db.Office, 'office', OFF), ref(db.User, 'approvedBy', USR)],
    detailInclude: [
      ref(db.Project, 'project', PROJ),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
      { model: db.BudgetLine, as: 'lines', required: false },
    ],
    defaultOrder: [['fiscalYear', 'DESC'], ['code', 'ASC']],
    extend(r, helpers) {
      addTransition(r, helpers, 'Budget', {
        action: 'submit',
        permission: 'finance:create',
        from: ['draft'],
        to: 'submitted',
        after: submittedNotice('Budget', 'موازنة بانتظار الاعتماد', 'Budget awaiting approval', '/finance/budgets'),
      });
      addTransition(r, helpers, 'Budget', {
        action: 'approve',
        permission: 'finance:approve',
        from: ['submitted'],
        to: 'approved',
        sod: true,
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
        after: decisionNotice('Budget', '/finance/budgets', true),
      });
      addTransition(r, helpers, 'Budget', {
        action: 'return',
        permission: 'finance:approve',
        from: ['submitted'],
        to: 'draft',
        schema: reasonSchema,
        after: decisionNotice('Budget', '/finance/budgets', false),
      });
      addTransition(r, helpers, 'Budget', { action: 'close', permission: 'finance:approve', from: ['approved'], to: 'closed' });
    },
  })
);

router.use(
  '/budget-lines',
  createResourceRouter({
    name: 'BudgetLine',
    model: db.BudgetLine,
    module: 'finance',
    searchFields: ['code', 'description', 'category'],
    filterFields: ['budgetId', 'category'],
    readOnly: ['spentAmount', 'committedAmount'],
    include: [ref(db.Budget, 'budget', ['id', 'code', 'name', 'status', 'currency', 'projectId'])],
    defaultOrder: [['code', 'ASC']],
    transform: (json) => ({
      ...json,
      remaining: Math.round((json.plannedAmount - json.spentAmount) * 100) / 100,
      burnRate: json.plannedAmount ? Math.round((json.spentAmount / json.plannedAmount) * 1000) / 10 : 0,
    }),
    hooks: {
      beforeCreate: async (data, req, t) => {
        const budget = await db.Budget.findByPk(data.budgetId, { transaction: t });
        if (!budget) throw badRequest('Budget not found');
        if (budget.status !== 'draft') throw new AppError(409, 'Lines can only be added to draft budgets', 'INVALID_STATE');
        return data;
      },
      afterCreate: (rec, req, t) => recomputeBudgetTotal(rec.budgetId, t),
      beforeUpdate: async (rec, data, req, t) => {
        const budget = await db.Budget.findByPk(rec.budgetId, { transaction: t });
        if (budget.status !== 'draft') throw new AppError(409, 'Lines of a submitted/approved budget cannot be modified', 'INVALID_STATE');
        delete data.budgetId;
        return data;
      },
      afterUpdate: (rec, before, req, t) => recomputeBudgetTotal(rec.budgetId, t),
      beforeDelete: async (rec, req, t) => {
        const budget = await db.Budget.findByPk(rec.budgetId, { transaction: t });
        if (budget.status !== 'draft') throw new AppError(409, 'Lines of a submitted/approved budget cannot be deleted', 'INVALID_STATE');
        if (rec.spentAmount > 0) throw new AppError(409, 'Line has recorded expenditure', 'IN_USE');
        await rec.update({ plannedAmount: 0 }, { transaction: t });
        await recomputeBudgetTotal(rec.budgetId, t);
      },
    },
  })
);

/* -------------------------- transactions ------------------------- */

router.use(
  '/transactions',
  createResourceRouter({
    name: 'Transaction',
    model: db.Transaction,
    module: 'finance',
    searchFields: ['reference', 'description'],
    filterFields: ['type', 'status', 'projectId', 'budgetLineId', 'donorId', 'supplierId', 'officeId', 'paymentMethod', 'createdById'],
    dateField: 'date',
    scope: { office: 'officeId', own: ['createdById'] },
    readOnly: ['reference', 'status', 'submittedAt', 'approvedById', 'approvedAt', 'rejectionReason'],
    isLocked: (r) => ['submitted', 'approved', 'void'].includes(r.status),
    include: [
      ref(db.Project, 'project', PROJ),
      ref(db.BudgetLine, 'budgetLine', ['id', 'code', 'description']),
      ref(db.Donor, 'donor', ORG),
      ref(db.Supplier, 'supplier', ['id', 'name']),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'createdBy', USR),
      ref(db.User, 'approvedBy', USR),
    ],
    defaultOrder: [['date', 'DESC'], ['createdAt', 'DESC']],
    hooks: {
      beforeCreate: async (data, req, t) => {
        await assertBudgetLineMatchesProject(data.budgetLineId, data.projectId, t);
        data.reference = await nextReference(data.type === 'income' ? 'INC' : 'EXP', { transaction: t });
        data.status = 'draft';
        return data;
      },
      beforeUpdate: async (rec, data, req, t) => {
        await assertBudgetLineMatchesProject(data.budgetLineId ?? rec.budgetLineId, data.projectId ?? rec.projectId, t);
        if (rec.status === 'rejected') data.status = 'draft';
        return data;
      },
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'Transaction', {
        action: 'submit',
        permission: 'finance:create',
        from: ['draft', 'rejected'],
        to: 'submitted',
        apply: () => ({ submittedAt: new Date(), rejectionReason: null }),
        after: submittedNotice('Transaction', 'معاملة مالية بانتظار الاعتماد', 'Financial transaction awaiting approval', '/finance/transactions'),
      });
      addTransition(r, helpers, 'Transaction', {
        action: 'approve',
        permission: 'finance:approve',
        from: ['submitted'],
        to: 'approved',
        sod: true,
        schema: z.object({ allowOverBudget: z.boolean().optional() }),
        guard: async (rec, body, req, t) => {
          if (rec.type !== 'expense' || !rec.budgetLineId) return;
          const line = await db.BudgetLine.findByPk(rec.budgetLineId, { transaction: t });
          const amount = rec.amount * (rec.exchangeRate || 1);
          if (line && line.spentAmount + amount > line.plannedAmount && !body.allowOverBudget) {
            throw new AppError(409, 'This expense exceeds the remaining budget line balance', 'OVER_BUDGET', {
              planned: line.plannedAmount,
              spent: line.spentAmount,
              amount,
            });
          }
        },
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
        after: async (rec, req, t) => {
          if (rec.type === 'expense') await adjustSpent(rec.budgetLineId, rec.amount * (rec.exchangeRate || 1), t);
          await decisionNotice('Transaction', '/finance/transactions', true)(rec, req, t);
        },
      });
      addTransition(r, helpers, 'Transaction', {
        action: 'reject',
        permission: 'finance:approve',
        from: ['submitted'],
        to: 'rejected',
        schema: reasonSchema,
        apply: (rec, body) => ({ rejectionReason: body.reason }),
        after: decisionNotice('Transaction', '/finance/transactions', false),
      });
      addTransition(r, helpers, 'Transaction', {
        action: 'void',
        permission: 'finance:approve',
        from: ['approved'],
        to: 'void',
        schema: reasonSchema,
        apply: (rec, body) => ({ rejectionReason: `VOID: ${body.reason}` }),
        after: async (rec, req, t) => {
          if (rec.type === 'expense') await adjustSpent(rec.budgetLineId, -rec.amount * (rec.exchangeRate || 1), t);
        },
      });
    },
  })
);

/* ---------------------------- payments --------------------------- */

router.use(
  '/payments',
  createResourceRouter({
    name: 'Payment',
    model: db.Payment,
    module: 'finance',
    searchFields: ['reference', 'payee', 'notes'],
    filterFields: ['status', 'method', 'supplierId', 'projectId', 'officeId', 'purchaseOrderId'],
    dateField: 'date',
    scope: { office: 'officeId', own: ['createdById'] },
    readOnly: ['reference', 'status', 'approvedById', 'approvedAt', 'paidAt'],
    isLocked: (r) => ['approved', 'paid', 'cancelled'].includes(r.status),
    include: [
      ref(db.Supplier, 'supplier', ['id', 'name']),
      ref(db.Project, 'project', PROJ),
      ref(db.PurchaseOrder, 'purchaseOrder', ['id', 'reference']),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
    ],
    defaultOrder: [['date', 'DESC']],
    hooks: {
      beforeCreate: async (data, req, t) => {
        data.reference = await nextReference('PAY', { transaction: t });
        return data;
      },
      afterCreate: submittedNotice('Payment', 'دفعة بانتظار الاعتماد', 'Payment awaiting approval', '/finance/payments'),
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'Payment', {
        action: 'approve',
        permission: 'finance:approve',
        from: ['pending'],
        to: 'approved',
        sod: true,
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
        after: decisionNotice('Payment', '/finance/payments', true),
      });
      addTransition(r, helpers, 'Payment', {
        action: 'reject',
        permission: 'finance:approve',
        from: ['pending'],
        to: 'rejected',
        schema: reasonSchema,
        apply: (rec, body) => ({ notes: [rec.notes, `Rejected: ${body.reason}`].filter(Boolean).join('\n') }),
        after: decisionNotice('Payment', '/finance/payments', false),
      });
      addTransition(r, helpers, 'Payment', {
        action: 'pay',
        permission: 'finance:approve',
        from: ['approved'],
        to: 'paid',
        apply: () => ({ paidAt: new Date() }),
      });
      addTransition(r, helpers, 'Payment', { action: 'cancel', permission: 'finance:update', from: ['pending', 'rejected'], to: 'cancelled' });
    },
  })
);

/* ---------------------------- advances --------------------------- */

router.use(
  '/advances',
  createResourceRouter({
    name: 'Advance',
    model: db.Advance,
    module: 'finance',
    searchFields: ['reference', 'purpose'],
    filterFields: ['status', 'employeeId', 'projectId', 'officeId'],
    dateField: 'issueDate',
    scope: { office: 'officeId', own: ['createdById'], employee: 'employeeId' },
    readOnly: ['reference', 'status', 'approvedById', 'approvedAt', 'settledAmount', 'settlementDate', 'settlementNotes'],
    isLocked: (r) => !['requested', 'rejected'].includes(r.status),
    include: [
      ref(db.Employee, 'employee', EMP),
      ref(db.Project, 'project', PROJ),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
    ],
    transform: (json) => ({ ...json, outstanding: Math.round((json.amount - json.settledAmount) * 100) / 100 }),
    hooks: {
      beforeCreate: async (data, req, t) => {
        data.reference = await nextReference('ADV', { transaction: t });
        return data;
      },
      afterCreate: submittedNotice('Advance', 'طلب سلفة بانتظار الاعتماد', 'Advance request awaiting approval', '/finance/advances'),
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'Advance', {
        action: 'approve',
        permission: 'finance:approve',
        from: ['requested'],
        to: 'approved',
        sod: true,
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
        after: decisionNotice('Advance', '/finance/advances', true),
      });
      addTransition(r, helpers, 'Advance', {
        action: 'reject',
        permission: 'finance:approve',
        from: ['requested'],
        to: 'rejected',
        schema: reasonSchema,
        apply: (rec, body) => ({ settlementNotes: `Rejected: ${body.reason}` }),
        after: decisionNotice('Advance', '/finance/advances', false),
      });
      addTransition(r, helpers, 'Advance', {
        action: 'issue',
        permission: 'finance:approve',
        from: ['approved'],
        to: 'issued',
        apply: (rec) => ({ issueDate: rec.issueDate || new Date().toISOString().slice(0, 10) }),
      });
      addTransition(r, helpers, 'Advance', {
        action: 'settle',
        permission: 'finance:update',
        from: ['issued', 'partially_settled'],
        schema: z.object({ amount: z.coerce.number().positive(), notes: z.string().max(2000).optional() }),
        apply: (rec, body) => {
          const settled = Math.round((rec.settledAmount + body.amount) * 100) / 100;
          if (settled > rec.amount) throw badRequest('Settlement exceeds the advance amount');
          return {
            settledAmount: settled,
            status: settled >= rec.amount ? 'settled' : 'partially_settled',
            settlementDate: new Date().toISOString().slice(0, 10),
            settlementNotes: [rec.settlementNotes, body.notes].filter(Boolean).join('\n') || null,
          };
        },
      });
    },
  })
);

module.exports = router;
module.exports.noteSchema = noteSchema;
