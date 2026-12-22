'use strict';
const { z } = require('zod');
const db = require('../models');
const config = require('../config');
const audit = require('./audit.service');
const { requirePermission } = require('../middleware/auth');
const { AppError, forbidden } = require('../utils/errors');

/**
 * Register a state-transition endpoint: POST /:id/<action>
 *
 * opts = {
 *   action: 'approve', permission: 'finance:approve', from: ['submitted'], to: 'approved',
 *   statusField: 'status', sod: true (creator cannot perform it), sodField: 'createdById',
 *   schema: zod schema for body, apply: async (record, body, req, t) => extra updates object,
 *   after: async (record, req, t) => side effects (budget updates, notifications)
 * }
 */
function addTransition(router, helpers, entityName, opts) {
  const schema = opts.schema || z.object({}).passthrough();
  router.post(`/:id/${opts.action}`, requirePermission(opts.permission), async (req, res) => {
    const body = schema.parse(req.body || {});
    await db.sequelize.transaction(async (t) => {
      const record = await helpers.findScoped(req, req.params.id, { include: [], transaction: t, lock: t.LOCK.UPDATE });
      const field = opts.statusField || 'status';
      if (opts.from && !opts.from.includes(record[field])) {
        throw new AppError(409, `Cannot ${opts.action} a record with status "${record[field]}"`, 'INVALID_STATE');
      }
      const sodField = opts.sodField || 'createdById';
      if (opts.sod && config.finance.enforceSod && record[sodField] && record[sodField] === req.user.id) {
        throw forbidden('Segregation of duties: you cannot approve a record you created');
      }
      if (opts.guard) await opts.guard(record, body, req, t);
      const before = record.toJSON();
      const extra = opts.apply ? (await opts.apply(record, body, req, t)) || {} : {};
      await record.update({ ...(opts.to ? { [field]: opts.to } : {}), ...extra }, { transaction: t });
      if (opts.after) await opts.after(record, req, t, before);
      await audit.log(req, opts.action, entityName, record.id, audit.diff(before, record.toJSON()), {
        transaction: t,
        sensitive: !!opts.sensitive,
      });
    });
    const fresh = await helpers.findScoped(req, req.params.id);
    res.json({ data: helpers.sanitize(fresh, req.user) });
  });
}

const reasonSchema = z.object({ reason: z.string().trim().min(3).max(2000) });
const noteSchema = z.object({ note: z.string().trim().max(2000).optional().nullable() });

module.exports = { addTransition, reasonSchema, noteSchema };
