'use strict';
const express = require('express');
const { z } = require('zod');
const db = require('../models');
const audit = require('../services/audit.service');
const { requirePermission } = require('../middleware/auth');
const { containsPsea } = require('../services/rbac.service');
const { MODULES, ACTION_LABELS, allPermissionKeys } = require('../config/permissions');
const enums = require('../config/enums');
const { forbidden, notFound, conflict, badRequest } = require('../utils/errors');

const router = express.Router();
const ALL_KEYS = new Set(allPermissionKeys());

const roleSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{2,59}$/, 'Use lowercase letters, digits and underscores'),
  nameAr: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120),
  description: z.string().max(2000).nullable().optional(),
  dataScope: z.enum(enums.dataScope),
  clearanceLevel: z.coerce.number().int().min(1).max(4),
  permissions: z.array(z.string()).max(500).default([]),
});

const include = [{ model: db.Permission, as: 'permissions', attributes: ['id', 'key'], through: { attributes: [] } }];

async function serialize(role) {
  const json = role.toJSON();
  json.permissions = (json.permissions || []).map((p) => p.key).sort();
  json.userCount = await db.UserRole.count({ where: { roleId: role.id } });
  return json;
}

function assertPseaChange(req, beforeKeys, afterKeys) {
  const beforeP = beforeKeys.filter((k) => k.startsWith('psea:')).sort().join(',');
  const afterP = afterKeys.filter((k) => k.startsWith('psea:')).sort().join(',');
  if (beforeP !== afterP && !req.user.can('psea:manage_access')) {
    throw forbidden('Changing PSEA permissions requires the "Manage PSEA access" permission');
  }
}

router.get('/catalogue', requirePermission('roles:view', 'users:view'), (req, res) => {
  res.json({ data: { modules: MODULES, actionLabels: ACTION_LABELS } });
});

router.get('/', requirePermission('roles:view', 'users:view'), async (req, res) => {
  const roles = await db.Role.findAll({ include, order: [['isSystem', 'DESC'], ['nameAr', 'ASC']] });
  res.json({ data: await Promise.all(roles.map(serialize)) });
});

router.get('/:id', requirePermission('roles:view'), async (req, res) => {
  const role = await db.Role.findByPk(req.params.id, { include });
  if (!role) throw notFound();
  res.json({ data: await serialize(role) });
});

router.post('/', requirePermission('roles:create'), async (req, res) => {
  const data = roleSchema.parse(req.body);
  const invalid = data.permissions.filter((k) => !ALL_KEYS.has(k));
  if (invalid.length) throw badRequest(`Unknown permissions: ${invalid.join(', ')}`);
  if (containsPsea(data.permissions) && !req.user.can('psea:manage_access')) {
    throw forbidden('Granting PSEA permissions requires the "Manage PSEA access" permission');
  }
  const role = await db.sequelize.transaction(async (t) => {
    const r = await db.Role.create({ ...data, isSystem: false }, { transaction: t });
    const perms = await db.Permission.findAll({ where: { key: data.permissions }, transaction: t });
    await r.setPermissions(perms, { transaction: t });
    await audit.log(req, 'role.create', 'Role', r.id, { key: r.key, permissions: data.permissions }, { transaction: t });
    return r;
  });
  res.status(201).json({ data: await serialize(await db.Role.findByPk(role.id, { include })) });
});

router.put('/:id', requirePermission('roles:update'), async (req, res) => {
  const data = roleSchema.partial().parse(req.body);
  await db.sequelize.transaction(async (t) => {
    const role = await db.Role.findByPk(req.params.id, { include, transaction: t });
    if (!role) throw notFound();
    const beforeKeys = role.permissions.map((p) => p.key);
    if (role.isSystem) delete data.key; // system role keys are immutable
    const hasMembership = await db.UserRole.count({ where: { roleId: role.id, userId: req.user.id }, transaction: t });
    if (hasMembership && data.permissions) throw forbidden('You cannot change permissions of a role you hold');
    if (data.permissions) {
      const invalid = data.permissions.filter((k) => !ALL_KEYS.has(k));
      if (invalid.length) throw badRequest(`Unknown permissions: ${invalid.join(', ')}`);
      assertPseaChange(req, beforeKeys, data.permissions);
      const perms = await db.Permission.findAll({ where: { key: data.permissions }, transaction: t });
      await role.setPermissions(perms, { transaction: t });
    }
    const { permissions, ...fields } = data;
    await role.update(fields, { transaction: t });
    await audit.log(
      req,
      'role.update',
      'Role',
      role.id,
      {
        fields: Object.keys(fields),
        added: (permissions || beforeKeys).filter((k) => !beforeKeys.includes(k)),
        removed: permissions ? beforeKeys.filter((k) => !permissions.includes(k)) : [],
      },
      { transaction: t }
    );
  });
  res.json({ data: await serialize(await db.Role.findByPk(req.params.id, { include })) });
});

router.delete('/:id', requirePermission('roles:delete'), async (req, res) => {
  const role = await db.Role.findByPk(req.params.id, { include });
  if (!role) throw notFound();
  if (role.isSystem) throw forbidden('System roles cannot be deleted');
  if (await db.UserRole.count({ where: { roleId: role.id } })) throw conflict('Role is assigned to users');
  assertPseaChange(req, role.permissions.map((p) => p.key), []);
  await role.destroy();
  await audit.log(req, 'role.delete', 'Role', role.id, { key: role.key });
  res.json({ success: true });
});

module.exports = router;
