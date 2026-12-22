'use strict';
/**
 * PSEA & Safeguarding (SRD §3.10). Isolated module:
 *  - every endpoint requires psea:* permissions (System Administrators do not hold them by default);
 *  - identifying fields are encrypted at rest and only decrypted for psea:view_identity;
 *  - audit entries are flagged sensitive (no content stored) and include read access;
 *  - non-supervisors only see the cases they manage.
 */
const express = require('express');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('../services/audit.service');
const psea = require('../services/psea.service');
const { createResourceRouter, ref } = require('../services/resource.service');
const { addTransition, reasonSchema } = require('../services/workflow.service');
const { notifyUsers } = require('../services/notification.service');
const { requirePermission } = require('../middleware/auth');
const { nextReference } = require('../utils/reference');
const { AppError, forbidden } = require('../utils/errors');
const { USR, OFF, PROJ } = require('./_refs');

const router = express.Router();

const complaintExtra = {
  complainantName: z.string().trim().max(200).nullable().optional(),
  complainantContact: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(20000).nullable().optional(),
};

/* ---------------------------- complaints ------------------------- */

router.use(
  '/complaints',
  createResourceRouter({
    name: 'Complaint',
    model: db.Complaint,
    module: 'psea',
    auditSensitive: true,
    auditView: true,
    searchFields: ['referenceCode'],
    filterFields: ['status', 'category', 'channel', 'sensitivity', 'governorate', 'officeId', 'projectId'],
    dateField: 'receivedAt',
    readOnly: ['referenceCode', 'closedAt', 'receivedById'],
    extraFields: complaintExtra,
    schemaOverrides: { receivedAt: z.coerce.date().optional() },
    include: [ref(db.Office, 'office', OFF), ref(db.Project, 'project', PROJ), ref(db.User, 'receivedBy', USR)],
    defaultOrder: [['receivedAt', 'DESC']],
    hooks: {
      beforeCreate: (data, req) => {
        const out = psea.encryptComplaintInput(data);
        out.referenceCode = psea.complaintReference();
        out.receivedById = req.user.id;
        out.receivedAt = out.receivedAt || new Date();
        return out;
      },
      beforeUpdate: (rec, data) => {
        const out = psea.encryptComplaintInput({ isAnonymous: data.isAnonymous ?? rec.isAnonymous, ...data });
        if (out.status === 'closed' && rec.status !== 'closed') out.closedAt = new Date();
        return out;
      },
    },
    extend(r, helpers) {
      // Detail with decrypted fields (overrides generic GET /:id)
      r.get('/:id', requirePermission('psea:view'), async (req, res) => {
        const rec = await helpers.findScoped(req, req.params.id, {
          include: [ref(db.Office, 'office', OFF), ref(db.Project, 'project', PROJ), ref(db.User, 'receivedBy', USR)],
        });
        await audit.log(req, req.user.can('psea:view_identity') ? 'view_identity' : 'view', 'Complaint', rec.id, null, { sensitive: true });
        const cases = await db.Case.findAll({ where: { complaintId: rec.id, ...psea.caseVisibilityWhere(req.user) }, attributes: ['id', 'caseNumber', 'status'] });
        res.json({ data: { ...psea.presentComplaint(helpers.sanitize(rec, req.user), req.user, rec.toJSON()), cases } });
      });

      // Open a case from a complaint
      r.post('/:id/open-case', requirePermission('psea:create'), async (req, res) => {
        const body = z
          .object({
            title: z.string().trim().min(3).max(250),
            caseManagerId: z.string().uuid(),
            priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
            responseDeadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
            summary: z.string().max(20000).optional(),
          })
          .parse(req.body);
        const manager = await db.User.findByPk(body.caseManagerId, {
          include: [{ model: db.Role, as: 'roles', include: [{ model: db.Permission, as: 'permissions', where: { key: 'psea:view' }, required: true }], required: true }],
        });
        if (!manager) throw new AppError(422, 'Case manager must be a PSEA-authorised user', 'VALIDATION_ERROR');
        const created = await db.sequelize.transaction(async (t) => {
          const complaint = await helpers.findScoped(req, req.params.id, { include: [], transaction: t, lock: t.LOCK.UPDATE });
          if (['closed', 'rejected'].includes(complaint.status)) throw new AppError(409, 'Complaint is closed', 'INVALID_STATE');
          const c = await db.Case.create(
            {
              caseNumber: await nextReference('CASE', { transaction: t }),
              complaintId: complaint.id,
              title: body.title,
              caseManagerId: body.caseManagerId,
              priority: body.priority,
              responseDeadline: body.responseDeadline || null,
              summaryEnc: psea.encrypt(body.summary),
              openedAt: new Date(),
              createdById: req.user.id,
            },
            { transaction: t }
          );
          await complaint.update({ status: 'referred_to_case' }, { transaction: t });
          await audit.log(req, 'case.open', 'Case', c.id, { complaintId: complaint.id }, { sensitive: true, transaction: t });
          await notifyUsers(
            [body.caseManagerId].filter((id) => id !== req.user.id),
            { type: 'psea.case_assigned', titleAr: `تم إسناد حالة حماية إليك (${c.caseNumber})`, titleEn: `A safeguarding case was assigned to you (${c.caseNumber})`, link: '/psea/cases', entity: 'Case', entityId: c.id },
            { transaction: t }
          );
          return c;
        });
        res.status(201).json({ data: { id: created.id, caseNumber: created.caseNumber } });
      });

      // Anonymous statistics
      r.get('/stats/summary', requirePermission('psea:view'), async (req, res) => {
        res.json({ data: await psea.statistics(req.query) });
      });
    },
  })
);

/* ------------------------------ cases ---------------------------- */

router.use(
  '/cases',
  createResourceRouter({
    name: 'Case',
    model: db.Case,
    module: 'psea',
    auditSensitive: true,
    auditView: true,
    searchFields: ['caseNumber', 'title'],
    filterFields: ['status', 'priority', 'caseManagerId', 'complaintId'],
    dateField: 'openedAt',
    readOnly: ['caseNumber', 'openedAt', 'closedAt', 'closureReason', 'complaintId'],
    extraFields: { summary: z.string().max(20000).nullable().optional() },
    listWhere: (req) => psea.caseVisibilityWhere(req.user),
    canAccess: psea.canAccessCase,
    include: [ref(db.User, 'caseManager', USR), ref(db.Complaint, 'complaint', ['id', 'referenceCode', 'category', 'sensitivity'])],
    defaultOrder: [['openedAt', 'DESC']],
    disable: ['create'], // cases are opened from complaints
    hooks: {
      beforeUpdate: (rec, data, req) => {
        if ('caseManagerId' in data && data.caseManagerId !== rec.caseManagerId && !req.user.can('psea:approve')) {
          throw forbidden('Only the PSEA focal point can reassign cases');
        }
        if ('summary' in data) {
          data.summaryEnc = psea.encrypt(data.summary);
          delete data.summary;
        }
        if (data.status === 'closed') throw new AppError(409, 'Use the close action to close a case', 'INVALID_STATE');
        return data;
      },
    },
    extend(r, helpers) {
      r.get('/:id', requirePermission('psea:view'), async (req, res) => {
        const rec = await helpers.findScoped(req, req.params.id);
        await audit.log(req, 'view', 'Case', rec.id, null, { sensitive: true });
        const [actions, referrals] = await Promise.all([
          db.CaseAction.findAll({ where: { caseId: rec.id }, include: [ref(db.User, 'performedBy', USR)], order: [['actionDate', 'DESC']] }),
          db.Referral.findAll({ where: { caseId: rec.id }, order: [['referralDate', 'DESC']] }),
        ]);
        res.json({
          data: {
            ...helpers.sanitize(rec, req.user),
            summary: psea.decrypt(rec.summaryEnc),
            actions: actions.map((a) => {
              const j = a.toJSON();
              const notes = psea.decrypt(j.notesEnc);
              delete j.notesEnc;
              return { ...j, notes };
            }),
            referrals,
          },
        });
      });

      r.post('/:id/actions', requirePermission('psea:update'), async (req, res) => {
        const body = z
          .object({
            actionType: z.string().trim().min(2).max(100),
            actionDate: z.coerce.date().optional(),
            notes: z.string().max(20000).optional(),
          })
          .parse(req.body);
        const rec = await helpers.findScoped(req, req.params.id, { include: [] });
        if (rec.status === 'closed') throw new AppError(409, 'Case is closed', 'INVALID_STATE');
        const action = await db.CaseAction.create({
          caseId: rec.id,
          actionType: body.actionType,
          actionDate: body.actionDate || new Date(),
          notesEnc: psea.encrypt(body.notes),
          performedById: req.user.id,
        });
        await audit.log(req, 'case.action', 'Case', rec.id, { actionId: action.id }, { sensitive: true });
        res.status(201).json({ data: { id: action.id } });
      });

      addTransition(r, helpers, 'Case', {
        action: 'close',
        permission: 'psea:approve',
        from: ['open', 'investigating', 'action_taken', 'referred'],
        to: 'closed',
        sensitive: true,
        schema: z.object({ reason: z.string().trim().min(3).max(5000), survivorSupportProvided: z.boolean().optional() }),
        apply: (rec, body) => ({
          closedAt: new Date(),
          closureReason: body.reason,
          survivorSupportProvided: body.survivorSupportProvided ?? rec.survivorSupportProvided,
        }),
        after: async (rec, req, t) => {
          if (!rec.complaintId) return;
          const open = await db.Case.count({ where: { complaintId: rec.complaintId, status: { [Op.ne]: 'closed' } }, transaction: t });
          if (!open) await db.Complaint.update({ status: 'closed', closedAt: new Date() }, { where: { id: rec.complaintId }, transaction: t });
        },
      });
      addTransition(r, helpers, 'Case', {
        action: 'reopen',
        permission: 'psea:approve',
        from: ['closed'],
        to: 'open',
        sensitive: true,
        schema: reasonSchema,
        apply: () => ({ closedAt: null }),
      });
    },
  })
);

/* ---------------------------- referrals -------------------------- */

const visibleCaseIds = (user) =>
  user.can('psea:approve')
    ? {}
    : {
        caseId: {
          [Op.in]: db.sequelize.literal(
            `(SELECT "id" FROM "Cases" WHERE "deletedAt" IS NULL AND ("caseManagerId" = ${db.sequelize.escape(user.id)} OR "createdById" = ${db.sequelize.escape(user.id)}))`
          ),
        },
      };

router.use(
  '/referrals',
  createResourceRouter({
    name: 'Referral',
    model: db.Referral,
    module: 'psea',
    auditSensitive: true,
    searchFields: ['referredTo'],
    filterFields: ['caseId', 'status', 'serviceType'],
    dateField: 'referralDate',
    listWhere: (req) => visibleCaseIds(req.user),
    include: [ref(db.Case, 'case', ['id', 'caseNumber', 'caseManagerId', 'createdById'])],
    canAccess: (rec, user) => !rec.case || psea.canAccessCase(rec.case, user),
    defaultOrder: [['referralDate', 'DESC']],
    hooks: {
      beforeCreate: async (data, req, t) => {
        const c = await db.Case.findByPk(data.caseId, { transaction: t });
        if (!c || !psea.canAccessCase(c, req.user)) throw forbidden('No access to this case');
        if (!data.consentObtained) throw new AppError(422, 'Informed consent is required before referral', 'CONSENT_REQUIRED');
        return data;
      },
    },
  })
);

module.exports = router;
