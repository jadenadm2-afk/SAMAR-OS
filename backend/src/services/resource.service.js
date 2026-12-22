'use strict';
const express = require('express');
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const audit = require('./audit.service');
const { buildSchemas } = require('../validators/autoSchema');
const { requirePermission } = require('../middleware/auth');
const { notFound, forbidden, badRequest } = require('../utils/errors');
const { buildWorkbook } = require('../utils/excel');

/* ------------------------------------------------------------------ */
/* Data scope (row-level security)                                    */
/* ------------------------------------------------------------------ */

/**
 * Build a Sequelize where-clause restricting rows to the user's data scope.
 * scope config: { office: 'officeId', department: 'departmentId', own: ['createdById'], employee: 'employeeId' }
 * Returns {} when unrestricted.
 */
function scopeWhere(user, scope) {
  if (!scope || user.dataScope === 'all') return {};
  const own = [];
  (scope.own || []).forEach((f) => own.push({ [f]: user.id }));
  if (scope.employee && user.employeeId) own.push({ [scope.employee]: user.employeeId });
  if (scope.extra) own.push(...scope.extra(user));

  const ors = [...own];
  if (user.dataScope === 'office' || user.dataScope === 'department') {
    if (user.dataScope === 'department' && scope.department && user.departmentId) {
      ors.push({ [scope.department]: user.departmentId });
    } else if (scope.office && user.officeId) {
      ors.push({ [scope.office]: user.officeId });
    }
  }
  if (!ors.length) {
    // Scoped resource but no applicable field -> nothing visible.
    return { [Op.and]: [db.sequelize.literal('1=0')] };
  }
  return ors.length === 1 ? ors[0] : { [Op.or]: ors };
}

/** Remove fields the user is not allowed to read. */
function sanitize(record, user, cfg) {
  const json = typeof record.toJSON === 'function' ? record.toJSON() : { ...record };
  Object.keys(json).forEach((k) => {
    if (k.endsWith('Enc') || k === 'passwordHash') delete json[k];
  });
  Object.entries(cfg.sensitive || {}).forEach(([perm, fields]) => {
    if (!user.can(perm)) fields.forEach((f) => delete json[f]);
  });
  return cfg.transform ? cfg.transform(json, user) : json;
}

/** Strip fields the user is not allowed to write. */
function stripUnwritable(data, user, cfg) {
  Object.entries(cfg.sensitiveWrite || {}).forEach(([perm, fields]) => {
    if (!user.can(perm)) fields.forEach((f) => delete data[f]);
  });
  return data;
}

/** Append scope-required includes (e.g. employee for '$employee.officeId$') unless already present. */
function mergeIncludes(include, extra) {
  const list = [...(include || [])];
  (extra || []).forEach((inc) => {
    if (!list.some((i) => i.as === inc.as)) list.push(inc);
  });
  return list;
}

/* ------------------------------------------------------------------ */
/* Query parsing                                                      */
/* ------------------------------------------------------------------ */

const listQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(20),
    q: z.string().max(200).optional(),
    sort: z.string().max(60).optional(),
    order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
    dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
    dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
  })
  .passthrough();

function buildListOptions(req, cfg, extraWhere = {}) {
  const query = listQuerySchema.parse(req.query);
  const model = cfg.model;
  const attrs = model.rawAttributes;
  const and = [scopeWhere(req.user, cfg.scope), extraWhere];

  if (query.q && cfg.searchFields && cfg.searchFields.length) {
    const term = `%${query.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    and.push({
      [Op.or]: cfg.searchFields.map((f) =>
        attrs[f] && ['STRING', 'TEXT'].includes(attrs[f].type.key)
          ? { [f]: { [Op.iLike]: term } }
          : db.sequelize.where(db.sequelize.cast(db.sequelize.col(`${model.name}.${f}`), 'text'), { [Op.iLike]: term })
      ),
    });
  }
  (cfg.filterFields || []).forEach((f) => {
    const val = req.query[f];
    if (val === undefined || val === '') return;
    if (val === 'null') and.push({ [f]: null });
    else if (typeof val === 'string' && val.includes(',')) and.push({ [f]: { [Op.in]: val.split(',') } });
    else and.push({ [f]: val });
  });
  if (cfg.dateField && (query.dateFrom || query.dateTo)) {
    const range = {};
    if (query.dateFrom) range[Op.gte] = query.dateFrom;
    if (query.dateTo) range[Op.lte] = query.dateTo;
    and.push({ [cfg.dateField]: range });
  }

  let order = cfg.defaultOrder || [['createdAt', 'DESC']];
  if (query.sort && attrs[query.sort]) order = [[query.sort, (query.order || 'asc').toUpperCase()]];

  return {
    where: { [Op.and]: and },
    order,
    include: mergeIncludes(typeof cfg.include === 'function' ? cfg.include(req) : cfg.include || [], cfg.scopeInclude),
    page: query.page,
    pageSize: query.pageSize,
  };
}

/* ------------------------------------------------------------------ */
/* Router factory                                                      */
/* ------------------------------------------------------------------ */

/**
 * Create a REST router for a resource with RBAC, data scope, validation, audit and export.
 *
 * cfg = {
 *   name, model, module,
 *   searchFields, filterFields, dateField, include, defaultOrder,
 *   scope, sensitive, sensitiveWrite, readOnly (fields managed by workflows),
 *   schemaOverrides, refine,
 *   hooks: { beforeCreate, afterCreate, beforeUpdate, afterUpdate, beforeDelete },
 *   extend(router, helpers) -> add custom routes (registered before /:id),
 *   disable: ['create'|'update'|'delete'|'export'], auditSensitive,
 *   permissions: { view, create, update, delete, export } (override keys)
 * }
 */
function createResourceRouter(cfg) {
  const router = express.Router();
  const perm = {
    view: `${cfg.module}:view`,
    create: `${cfg.module}:create`,
    update: `${cfg.module}:update`,
    delete: `${cfg.module}:delete`,
    export: `${cfg.module}:export`,
    ...(cfg.permissions || {}),
  };
  const disabled = new Set(cfg.disable || []);
  const schemas = buildSchemas(cfg.model, {
    exclude: cfg.readOnly || [],
    overrides: cfg.schemaOverrides || {},
    extraFields: cfg.extraFields || {},
    refine: cfg.refine,
  });
  const hooks = cfg.hooks || {};
  const hasOffice = !!cfg.model.rawAttributes.officeId;
  const hasCreatedBy = !!cfg.model.rawAttributes.createdById;

  async function findScoped(req, id, options = {}) {
    const baseInclude = options.include !== undefined ? options.include : cfg.detailInclude || cfg.include || [];
    const record = await cfg.model.findOne({
      where: { [Op.and]: [{ id }, scopeWhere(req.user, cfg.scope)] },
      include: mergeIncludes(baseInclude, cfg.scopeInclude),
      transaction: options.transaction,
      lock: options.lock ? { level: options.lock, of: cfg.model } : undefined,
    });
    if (!record) throw notFound();
    if (cfg.canAccess && !cfg.canAccess(record, req.user)) throw notFound();
    return record;
  }

  const helpers = { findScoped, perm, sanitize: (r, u) => sanitize(r, u, cfg), schemas };

  // LIST
  router.get('/', requirePermission(perm.view), async (req, res) => {
    const opts = buildListOptions(req, cfg, cfg.listWhere ? cfg.listWhere(req) : {});
    const { rows, count } = await cfg.model.findAndCountAll({
      where: opts.where,
      include: opts.include,
      order: opts.order,
      limit: opts.pageSize,
      offset: (opts.page - 1) * opts.pageSize,
      distinct: true,
    });
    res.json({
      data: rows.map((r) => sanitize(r, req.user, cfg)),
      meta: { page: opts.page, pageSize: opts.pageSize, total: count },
    });
  });

  // EXPORT (xlsx or json for client-side PDF rendering)
  if (!disabled.has('export')) {
    router.get('/export', requirePermission(perm.export), async (req, res) => {
      const opts = buildListOptions(req, cfg, cfg.listWhere ? cfg.listWhere(req) : {});
      const rows = await cfg.model.findAll({ where: opts.where, include: opts.include, order: opts.order, limit: 10000 });
      const data = rows.map((r) => sanitize(r, req.user, cfg));
      const format = req.query.format === 'json' ? 'json' : 'xlsx';
      await audit.log(req, 'export', cfg.name, null, { format, count: data.length, filters: req.query }, { sensitive: !!cfg.auditSensitive });
      if (format === 'json') return res.json({ data, meta: { total: data.length } });

      let columns;
      try {
        columns = req.query.columns ? JSON.parse(req.query.columns) : null;
      } catch (e) {
        throw badRequest('Invalid columns parameter');
      }
      if (!Array.isArray(columns) || !columns.length) {
        columns = Object.keys(cfg.model.rawAttributes)
          .filter((k) => !k.endsWith('Enc') && !['deletedAt', 'passwordHash'].includes(k))
          .map((k) => ({ key: k, title: k }));
      }
      const wb = await buildWorkbook({
        sheetName: cfg.name,
        title: req.query.title || cfg.name,
        columns,
        rows: data,
        rtl: req.query.lang !== 'en',
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${cfg.name}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
      await wb.xlsx.write(res);
      res.end();
    });
  }

  // Custom routes (registered after list/export, before generic /:id handlers)
  if (cfg.extend) cfg.extend(router, helpers);

  // DETAIL
  router.get('/:id', requirePermission(perm.view), async (req, res) => {
    const record = await findScoped(req, req.params.id);
    if (cfg.auditView) await audit.log(req, 'view', cfg.name, record.id, null, { sensitive: true });
    res.json({ data: sanitize(record, req.user, cfg) });
  });

  // CREATE
  if (!disabled.has('create')) {
    router.post('/', requirePermission(perm.create), async (req, res) => {
      let data = stripUnwritable(schemas.create.parse(req.body), req.user, cfg);
      if (hasCreatedBy) data.createdById = req.user.id;
      if (hasOffice && cfg.scope && cfg.scope.office && req.user.dataScope !== 'all') {
        // Non-global users can only create records in their own office.
        data.officeId = req.user.officeId || null;
      } else if (hasOffice && !data.officeId && cfg.defaultOffice !== false) {
        data.officeId = req.user.officeId || null;
      }
      const record = await db.sequelize.transaction(async (t) => {
        if (hooks.beforeCreate) data = (await hooks.beforeCreate(data, req, t)) || data;
        const created = await cfg.model.create(data, { transaction: t });
        if (hooks.afterCreate) await hooks.afterCreate(created, req, t);
        await audit.log(req, 'create', cfg.name, created.id, cfg.auditSensitive ? data : created.toJSON(), {
          sensitive: !!cfg.auditSensitive,
          transaction: t,
        });
        return created;
      });
      const fresh = await findScoped(req, record.id).catch(() => record);
      res.status(201).json({ data: sanitize(fresh, req.user, cfg) });
    });
  }

  // UPDATE
  if (!disabled.has('update')) {
    const handler = async (req, res) => {
      let data = stripUnwritable(schemas.update.parse(req.body), req.user, cfg);
      if (hasOffice && cfg.scope && cfg.scope.office && req.user.dataScope !== 'all') delete data.officeId;
      await db.sequelize.transaction(async (t) => {
        const record = await findScoped(req, req.params.id, { include: [], transaction: t, lock: t.LOCK.UPDATE });
        if (cfg.isLocked && cfg.isLocked(record)) throw forbidden('This record is locked and can no longer be edited');
        const before = record.toJSON();
        if (hooks.beforeUpdate) data = (await hooks.beforeUpdate(record, data, req, t)) || data;
        await record.update(data, { transaction: t });
        if (hooks.afterUpdate) await hooks.afterUpdate(record, before, req, t);
        await audit.log(req, 'update', cfg.name, record.id, audit.diff(before, record.toJSON()), {
          sensitive: !!cfg.auditSensitive,
          transaction: t,
        });
      });
      const fresh = await findScoped(req, req.params.id);
      res.json({ data: sanitize(fresh, req.user, cfg) });
    };
    router.put('/:id', requirePermission(perm.update), handler);
    router.patch('/:id', requirePermission(perm.update), handler);
  }

  // DELETE (soft delete where model is paranoid)
  if (!disabled.has('delete')) {
    router.delete('/:id', requirePermission(perm.delete), async (req, res) => {
      await db.sequelize.transaction(async (t) => {
        const record = await findScoped(req, req.params.id, { include: [], transaction: t });
        if (cfg.isLocked && cfg.isLocked(record)) throw forbidden('This record is locked and cannot be deleted');
        if (hooks.beforeDelete) await hooks.beforeDelete(record, req, t);
        await record.destroy({ transaction: t });
        await audit.log(req, 'delete', cfg.name, record.id, null, { sensitive: !!cfg.auditSensitive, transaction: t });
      });
      res.json({ success: true });
    });
  }

  return router;
}

/** Shorthand include builder: ref(db.Project, 'project', ['id','code','nameAr','nameEn']) */
const ref = (model, as, attributes) => ({ model, as, attributes, required: false });

module.exports = { createResourceRouter, scopeWhere, sanitize, buildListOptions, mergeIncludes, ref };
