'use strict';
const express = require('express');
const { z } = require('zod');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { addTransition, reasonSchema } = require('../services/workflow.service');
const { notifyPermission, notifyUsers } = require('../services/notification.service');
const { applyStockMovement } = require('../services/inventory.service');
const { nextReference } = require('../utils/reference');
const { AppError, badRequest } = require('../utils/errors');
const { USR, OFF, PROJ } = require('./_refs');

const router = express.Router();

const itemsSchema = z
  .array(
    z.object({
      description: z.string().trim().min(1).max(500),
      quantity: z.coerce.number().positive(),
      unit: z.string().trim().max(30).optional().default('unit'),
      unitPrice: z.coerce.number().min(0).default(0),
      inventoryItemId: z.string().uuid().optional().nullable(),
    })
  )
  .max(200);

const itemsTotal = (items) => Math.round((items || []).reduce((s, i) => s + i.quantity * i.unitPrice, 0) * 100) / 100;

/* ---------------------------- suppliers -------------------------- */

router.use(
  '/suppliers',
  createResourceRouter({
    name: 'Supplier',
    model: db.Supplier,
    module: 'procurement',
    searchFields: ['name', 'registrationNumber', 'category', 'contactPerson', 'phone', 'email'],
    filterFields: ['status', 'category'],
    defaultOrder: [['name', 'ASC']],
  })
);

/* ------------------------ purchase requests ---------------------- */

router.use(
  '/purchase-requests',
  createResourceRouter({
    name: 'PurchaseRequest',
    model: db.PurchaseRequest,
    module: 'procurement',
    searchFields: ['reference', 'title', 'justification'],
    filterFields: ['status', 'projectId', 'officeId', 'requesterId', 'budgetLineId'],
    dateField: 'neededBy',
    scope: { office: 'officeId', own: ['createdById', 'requesterId'] },
    readOnly: ['reference', 'status', 'submittedAt', 'approvedById', 'approvedAt', 'rejectionReason', 'estimatedTotal'],
    schemaOverrides: { items: itemsSchema },
    isLocked: (r) => !['draft', 'rejected'].includes(r.status),
    include: [
      ref(db.User, 'requester', USR),
      ref(db.Project, 'project', PROJ),
      ref(db.BudgetLine, 'budgetLine', ['id', 'code', 'description']),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
    ],
    detailInclude: [
      ref(db.User, 'requester', USR),
      ref(db.Project, 'project', PROJ),
      ref(db.BudgetLine, 'budgetLine', ['id', 'code', 'description']),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
      { model: db.Quotation, as: 'quotations', required: false, include: [ref(db.Supplier, 'supplier', ['id', 'name'])] },
    ],
    hooks: {
      beforeCreate: async (data, req, t) => {
        data.reference = await nextReference('PR', { transaction: t });
        data.requesterId = data.requesterId || req.user.id;
        data.estimatedTotal = itemsTotal(data.items);
        return data;
      },
      beforeUpdate: (rec, data) => {
        if (data.items) data.estimatedTotal = itemsTotal(data.items);
        if (rec.status === 'rejected') data.status = 'draft';
        return data;
      },
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'PurchaseRequest', {
        action: 'submit',
        permission: 'procurement:create',
        from: ['draft', 'rejected'],
        to: 'submitted',
        guard: (rec) => {
          if (!rec.items || !rec.items.length) throw badRequest('Add at least one item before submitting');
        },
        apply: () => ({ submittedAt: new Date(), rejectionReason: null }),
        after: async (rec, req, t) =>
          notifyPermission(
            'procurement:approve',
            {
              type: 'purchase_request.submitted',
              titleAr: `طلب شراء ${rec.reference} بانتظار الاعتماد`,
              titleEn: `Purchase request ${rec.reference} awaiting approval`,
              link: '/procurement/purchase-requests',
              entity: 'PurchaseRequest',
              entityId: rec.id,
            },
            { officeId: rec.officeId, excludeUserId: req.user.id, transaction: t }
          ),
      });
      addTransition(r, helpers, 'PurchaseRequest', {
        action: 'approve',
        permission: 'procurement:approve',
        from: ['submitted'],
        to: 'approved',
        sod: true,
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
        after: (rec, req, t) =>
          notifyUsers(
            [rec.createdById, rec.requesterId],
            { type: 'purchase_request.approved', titleAr: `تم اعتماد طلب الشراء ${rec.reference}`, titleEn: `Purchase request ${rec.reference} approved`, link: '/procurement/purchase-requests', entity: 'PurchaseRequest', entityId: rec.id },
            { transaction: t }
          ),
      });
      addTransition(r, helpers, 'PurchaseRequest', {
        action: 'reject',
        permission: 'procurement:approve',
        from: ['submitted'],
        to: 'rejected',
        schema: reasonSchema,
        apply: (rec, body) => ({ rejectionReason: body.reason }),
        after: (rec, req, t) =>
          notifyUsers(
            [rec.createdById, rec.requesterId],
            { type: 'purchase_request.rejected', titleAr: `تم رفض طلب الشراء ${rec.reference}`, titleEn: `Purchase request ${rec.reference} rejected`, link: '/procurement/purchase-requests', entity: 'PurchaseRequest', entityId: rec.id },
            { transaction: t }
          ),
      });
      addTransition(r, helpers, 'PurchaseRequest', {
        action: 'cancel',
        permission: 'procurement:update',
        from: ['draft', 'submitted', 'approved', 'rejected'],
        to: 'cancelled',
      });
    },
  })
);

/* ---------------------------- quotations ------------------------- */

router.use(
  '/quotations',
  createResourceRouter({
    name: 'Quotation',
    model: db.Quotation,
    module: 'procurement',
    searchFields: ['quotationNumber', 'notes'],
    filterFields: ['purchaseRequestId', 'supplierId', 'isSelected'],
    dateField: 'date',
    readOnly: ['isSelected'],
    include: [ref(db.Supplier, 'supplier', ['id', 'name']), ref(db.PurchaseRequest, 'purchaseRequest', ['id', 'reference', 'title', 'status'])],
    defaultOrder: [['totalAmount', 'ASC']],
    extend(r, helpers) {
      addTransition(r, helpers, 'Quotation', {
        action: 'select',
        permission: 'procurement:approve',
        statusField: 'isSelected',
        apply: async (rec, body, req, t) => {
          await db.Quotation.update({ isSelected: false }, { where: { purchaseRequestId: rec.purchaseRequestId }, transaction: t });
          return { isSelected: true };
        },
      });
    },
  })
);

/* -------------------------- purchase orders ---------------------- */

router.use(
  '/purchase-orders',
  createResourceRouter({
    name: 'PurchaseOrder',
    model: db.PurchaseOrder,
    module: 'procurement',
    searchFields: ['reference', 'invoiceNumber'],
    filterFields: ['status', 'supplierId', 'projectId', 'officeId', 'purchaseRequestId'],
    dateField: 'orderDate',
    scope: { office: 'officeId', own: ['createdById'] },
    readOnly: [
      'reference', 'status', 'approvedById', 'approvedAt', 'receivedAt', 'receivedById', 'receiptNotes',
      'invoiceNumber', 'invoiceDate', 'invoiceAmount', 'totalAmount',
    ],
    schemaOverrides: { items: itemsSchema },
    isLocked: (r) => r.status !== 'draft',
    include: [
      ref(db.Supplier, 'supplier', ['id', 'name']),
      ref(db.PurchaseRequest, 'purchaseRequest', ['id', 'reference', 'title']),
      ref(db.Project, 'project', PROJ),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'approvedBy', USR),
      ref(db.User, 'receivedBy', USR),
    ],
    hooks: {
      beforeCreate: async (data, req, t) => {
        if (data.purchaseRequestId) {
          const pr = await db.PurchaseRequest.findByPk(data.purchaseRequestId, { transaction: t, lock: t.LOCK.UPDATE });
          if (!pr) throw badRequest('Purchase request not found');
          if (pr.status !== 'approved') throw new AppError(409, 'Purchase request must be approved before ordering', 'INVALID_STATE');
          if (!data.items || !data.items.length) data.items = pr.items;
          data.projectId = data.projectId || pr.projectId;
          await pr.update({ status: 'ordered' }, { transaction: t });
        }
        data.reference = await nextReference('PO', { transaction: t });
        data.totalAmount = itemsTotal(data.items);
        return data;
      },
      beforeUpdate: (rec, data) => {
        if (data.items) data.totalAmount = itemsTotal(data.items);
        return data;
      },
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'PurchaseOrder', {
        action: 'approve',
        permission: 'procurement:approve',
        from: ['draft'],
        to: 'approved',
        sod: true,
        apply: (rec, body, req) => ({ approvedById: req.user.id, approvedAt: new Date() }),
      });
      addTransition(r, helpers, 'PurchaseOrder', { action: 'send', permission: 'procurement:update', from: ['approved'], to: 'sent' });
      addTransition(r, helpers, 'PurchaseOrder', {
        action: 'receive',
        permission: 'procurement:update',
        from: ['approved', 'sent', 'partially_received'],
        schema: z.object({
          partial: z.boolean().optional().default(false),
          notes: z.string().max(2000).optional(),
          stock: z
            .array(z.object({ itemId: z.string().uuid(), quantity: z.coerce.number().positive() }))
            .optional()
            .default([]),
        }),
        apply: async (rec, body, req, t) => {
          for (const s of body.stock) {
            await applyStockMovement(
              {
                itemId: s.itemId,
                type: 'in',
                quantity: s.quantity,
                date: new Date().toISOString().slice(0, 10),
                reference: rec.reference,
                purchaseOrderId: rec.id,
                projectId: rec.projectId,
                officeId: rec.officeId,
                notes: `Received against ${rec.reference}`,
              },
              req,
              t
            );
          }
          return {
            status: body.partial ? 'partially_received' : 'received',
            receivedAt: new Date(),
            receivedById: req.user.id,
            receiptNotes: [rec.receiptNotes, body.notes].filter(Boolean).join('\n') || null,
          };
        },
      });
      addTransition(r, helpers, 'PurchaseOrder', {
        action: 'invoice',
        permission: 'procurement:update',
        from: ['received', 'partially_received'],
        to: 'invoiced',
        schema: z.object({
          invoiceNumber: z.string().trim().min(1).max(60),
          invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          invoiceAmount: z.coerce.number().positive(),
        }),
        apply: (rec, body) => body,
      });
      addTransition(r, helpers, 'PurchaseOrder', { action: 'close', permission: 'procurement:approve', from: ['invoiced', 'received'], to: 'closed' });
      addTransition(r, helpers, 'PurchaseOrder', { action: 'cancel', permission: 'procurement:approve', from: ['draft', 'approved', 'sent'], to: 'cancelled' });
    },
  })
);

module.exports = router;
