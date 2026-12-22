'use strict';
const express = require('express');
const { z } = require('zod');
const { Op } = require('sequelize');
const db = require('../models');
const audit = require('../services/audit.service');
const { requirePermission } = require('../middleware/auth');
const { hashPassword, validatePasswordPolicy } = require('../services/auth.service');
const { containsPsea, permissionKeysForRoles } = require('../services/rbac.service');
const { buildWorkbook } = require('../utils/excel');
const { randomToken } = require('../utils/crypto');
const { forbidden, notFound, badRequest } = require('../utils/errors');
const { OFF, NAMED } = require('./_refs');

const router = express.Router();

const include = [
  { model: db.Role, as: 'roles', attributes: ['id', 'key', 'nameAr', 'nameEn'], through: { attributes: [] } },
  { model: db.Office, as: 'office', attributes: OFF },
  { model: db.Department, as: 'department', attributes: NAMED },
  { model: db.Employee, as: 'employee', attributes: ['id', 'employeeNumber', 'fullNameAr'] },
];

const uuid = z.string().uuid();
const baseSchema = {
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email().max(150),
  phone: z.string().trim().max(30).nullable().optional(),
  locale: z.enum(['ar', 'en']).optional(),
  officeId: uuid.nullable().optional(),
  departmentId: uuid.nullable().optional(),
  isActive: z.boolean().optional(),
  roleIds: z.array(uuid).max(20).optional(),
};
const createSchema = z.object({ ...baseSchema, password: z.string().max(200).optional(), mustChangePassword: z.boolean().optional() });
const updateSchema = z.object(baseSchema).partial();

function serialize(user) {
  const json = user.toJSON();
  delete json.passwordHash;
  json.isLocked = !!json.lockedUntil && new Date(json.lockedUntil) > new Date();
  return json;
}

/** Generate a policy-compliant temporary password. */
function tempPassword() {
  return `Sm${randomToken(9).replace(/[^A-Za-z0-9]/g, 'x')}7a`;
}

/**
 * PSEA access safeguard (SRD §4): granting or revoking roles containing PSEA permissions
 * requires psea:manage_access. Users can never change their own roles.
 */
async function assertRoleChangeAllowed(req, targetUserId, beforeRoleIds, afterRoleIds) {
  if (targetUserId && targetUserId === req.user.id) throw forbidden('You cannot change your own roles');
  const added = afterRoleIds.filter((id) => !beforeRoleIds.includes(id));
  const removed = beforeRoleIds.filter((id) => !afterRoleIds.includes(id));
  const changedKeys = await permissionKeysForRoles([...added, ...removed]);
  if (containsPsea(changedKeys) && !req.user.can('psea:manage_access')) {
    throw forbidden('Assigning PSEA roles requires the "Manage PSEA access" permission');
  }
  const existing = await db.Role.count({ where: { id: afterRoleIds } });
  if (existing !== afterRoleIds.length) throw badRequest('One or more roles do not exist');
}

router.get('/', requirePermission('users:view'), async (req, res) => {
  const page = Math.max(parseInt(req.query.page || '1', 10), 1);
  const pageSize = Math.min(Math.max(parseInt(req.query.pageSize || '20', 10), 1), 200);
  const where = {};
  if (req.query.q) {
    const term = `%${String(req.query.q).slice(0, 100)}%`;
    where[Op.or] = [{ fullName: { [Op.iLike]: term } }, { email: { [Op.iLike]: term } }];
  }
  if (req.query.isActive !== undefined && req.query.isActive !== '') where.isActive = req.query.isActive === 'true';
  if (req.query.officeId) where.officeId = req.query.officeId;
  const roleFilter = req.query.roleId ? { id: req.query.roleId } : undefined;
  const { rows, count } = await db.User.findAndCountAll({
    where,
    include: include.map((i) => (i.as === 'roles' && roleFilter ? { ...i, where: roleFilter, required: true } : i)),
    order: [['fullName', 'ASC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
    distinct: true,
  });
  res.json({ data: rows.map(serialize), meta: { page, pageSize, total: count } });
});

router.get('/export', requirePermission('users:export'), async (req, res) => {
  const users = await db.User.findAll({ include, order: [['fullName', 'ASC']] });
  await audit.log(req, 'export', 'User', null, { count: users.length });
  const ar = req.query.lang !== 'en';
  const rows = users.map((u) => ({
    ...serialize(u),
    rolesText: u.roles.map((r) => (ar ? r.nameAr : r.nameEn)).join('، '),
    officeName: u.office ? (ar ? u.office.nameAr : u.office.nameEn) : '',
  }));
  const wb = await buildWorkbook({
    sheetName: 'Users',
    title: ar ? 'المستخدمون' : 'Users',
    rtl: ar,
    rows,
    columns: [
      { key: 'fullName', title: ar ? 'الاسم' : 'Name' },
      { key: 'email', title: ar ? 'البريد' : 'Email' },
      { key: 'rolesText', title: ar ? 'الأدوار' : 'Roles' },
      { key: 'officeName', title: ar ? 'المكتب' : 'Office' },
      { key: 'isActive', title: ar ? 'نشط' : 'Active' },
      { key: 'lastLoginAt', title: ar ? 'آخر دخول' : 'Last login' },
    ],
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="users.xlsx"');
  await wb.xlsx.write(res);
  res.end();
});

router.get('/:id', requirePermission('users:view'), async (req, res) => {
  const user = await db.User.findByPk(req.params.id, { include });
  if (!user) throw notFound();
  res.json({ data: serialize(user) });
});

router.post('/', requirePermission('users:create'), async (req, res) => {
  const data = createSchema.parse(req.body);
  const roleIds = data.roleIds || [];
  await assertRoleChangeAllowed(req, null, [], roleIds);
  let generated = null;
  let password = data.password;
  if (!password) {
    password = tempPassword();
    generated = password;
  }
  validatePasswordPolicy(password);
  const user = await db.sequelize.transaction(async (t) => {
    const u = await db.User.create(
      {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone || null,
        locale: data.locale || 'ar',
        officeId: data.officeId || null,
        departmentId: data.departmentId || null,
        isActive: data.isActive !== false,
        passwordHash: await hashPassword(password),
        mustChangePassword: data.mustChangePassword !== undefined ? data.mustChangePassword : true,
      },
      { transaction: t }
    );
    await u.setRoles(roleIds, { transaction: t });
    await audit.log(req, 'user.create', 'User', u.id, { email: u.email, roleIds }, { transaction: t });
    return u;
  });
  const fresh = await db.User.findByPk(user.id, { include });
  res.status(201).json({ data: serialize(fresh), temporaryPassword: generated });
});

router.put('/:id', requirePermission('users:update'), async (req, res) => {
  const data = updateSchema.parse(req.body);
  await db.sequelize.transaction(async (t) => {
    const user = await db.User.findByPk(req.params.id, { include, transaction: t });
    if (!user) throw notFound();
    const before = serialize(user);
    if (data.isActive === false && user.id === req.user.id) throw forbidden('You cannot deactivate your own account');
    if (data.roleIds) {
      const beforeIds = user.roles.map((r) => r.id);
      const changed = beforeIds.length !== data.roleIds.length || beforeIds.some((id) => !data.roleIds.includes(id));
      if (changed) {
        await assertRoleChangeAllowed(req, user.id, beforeIds, data.roleIds);
        await user.setRoles(data.roleIds, { transaction: t });
        await audit.log(req, 'user.roles_changed', 'User', user.id, { from: beforeIds, to: data.roleIds }, { transaction: t });
      }
    }
    const { roleIds, ...fields } = data;
    await user.update(fields, { transaction: t });
    if (data.isActive === false) {
      await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null }, transaction: t });
    }
    await audit.log(req, 'user.update', 'User', user.id, audit.diff(before, serialize(user)), { transaction: t });
  });
  const fresh = await db.User.findByPk(req.params.id, { include });
  res.json({ data: serialize(fresh) });
});

router.patch('/:id/status', requirePermission('users:update'), async (req, res) => {
  const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
  const user = await db.User.findByPk(req.params.id);
  if (!user) throw notFound();
  if (user.id === req.user.id) throw forbidden('You cannot change your own status');
  await user.update({ isActive });
  if (!isActive) await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null } });
  await audit.log(req, isActive ? 'user.activate' : 'user.deactivate', 'User', user.id);
  res.json({ data: serialize(user) });
});

router.post('/:id/reset-password', requirePermission('users:update'), async (req, res) => {
  const user = await db.User.findByPk(req.params.id);
  if (!user) throw notFound();
  const password = tempPassword();
  await user.update({
    passwordHash: await hashPassword(password),
    mustChangePassword: true,
    passwordChangedAt: new Date(),
    failedLoginAttempts: 0,
    lockedUntil: null,
  });
  await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null } });
  await audit.log(req, 'user.password_reset', 'User', user.id);
  res.json({ temporaryPassword: password });
});

router.post('/:id/unlock', requirePermission('users:update'), async (req, res) => {
  const user = await db.User.findByPk(req.params.id);
  if (!user) throw notFound();
  await user.update({ failedLoginAttempts: 0, lockedUntil: null });
  await audit.log(req, 'user.unlock', 'User', user.id);
  res.json({ data: serialize(user) });
});

router.delete('/:id', requirePermission('users:delete'), async (req, res) => {
  const user = await db.User.findByPk(req.params.id, { include });
  if (!user) throw notFound();
  if (user.id === req.user.id) throw forbidden('You cannot delete your own account');
  await assertRoleChangeAllowed(req, user.id, user.roles.map((r) => r.id), []);
  await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null } });
  await user.update({ isActive: false });
  await user.destroy();
  await audit.log(req, 'user.delete', 'User', user.id);
  res.json({ success: true });
});

module.exports = router;
