'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../models');
const { unauthorized, forbidden } = require('../utils/errors');

const SCOPE_RANK = { own: 1, department: 2, office: 3, all: 4 };

/** Build the security context (roles, permissions, data scope, clearance) for a user id. */
async function loadUserContext(userId) {
  const user = await db.User.findByPk(userId, {
    include: [
      {
        model: db.Role,
        as: 'roles',
        through: { attributes: [] },
        include: [{ model: db.Permission, as: 'permissions', through: { attributes: [] }, attributes: ['key'] }],
      },
      { model: db.Employee, as: 'employee', attributes: ['id', 'officeId', 'departmentId'] },
    ],
  });
  if (!user) return null;
  const permissions = new Set();
  let scope = 'own';
  let clearance = 1;
  user.roles.forEach((role) => {
    role.permissions.forEach((p) => permissions.add(p.key));
    if (SCOPE_RANK[role.dataScope] > SCOPE_RANK[scope]) scope = role.dataScope;
    if (role.clearanceLevel > clearance) clearance = role.clearanceLevel;
  });
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    locale: user.locale,
    isActive: user.isActive,
    officeId: user.officeId,
    departmentId: user.departmentId,
    employeeId: user.employee ? user.employee.id : null,
    mustChangePassword: user.mustChangePassword,
    passwordChangedAt: user.passwordChangedAt,
    roles: user.roles.map((r) => r.key),
    permissions,
    dataScope: scope,
    clearanceLevel: clearance,
    can(perm) {
      return permissions.has(perm);
    },
  };
}

/** Requires a valid Bearer access token. */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(unauthorized());
  let payload;
  try {
    payload = jwt.verify(token, config.jwt.accessSecret, { issuer: 'samar-os' });
  } catch (e) {
    return next(unauthorized(e.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token'));
  }
  if (payload.typ !== 'access') return next(unauthorized('Invalid token'));
  const ctx = await loadUserContext(payload.sub);
  if (!ctx || !ctx.isActive) return next(unauthorized('Account disabled or not found'));
  if (ctx.passwordChangedAt && payload.iat * 1000 < new Date(ctx.passwordChangedAt).getTime() - 1000) {
    return next(unauthorized('Session expired, please sign in again'));
  }
  req.user = ctx;
  return next();
}

/** Allow if the user has ANY of the given permissions. */
function requirePermission(...perms) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (perms.some((p) => req.user.permissions.has(p))) return next();
    return next(forbidden());
  };
}

/** Allow only if the user has ALL the given permissions. */
function requireAll(...perms) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (perms.every((p) => req.user.permissions.has(p))) return next();
    return next(forbidden());
  };
}

module.exports = { authenticate, requirePermission, requireAll, loadUserContext, SCOPE_RANK };
