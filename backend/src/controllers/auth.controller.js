'use strict';
const { z } = require('zod');
const config = require('../config');
const db = require('../models');
const authService = require('../services/auth.service');
const audit = require('../services/audit.service');
const { loadUserContext } = require('../middleware/auth');

const COOKIE_NAME = 'samar_rt';

function cookieOptions(expires) {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/api/auth',
    expires,
  };
}

function serializeContext(ctx) {
  return {
    id: ctx.id,
    fullName: ctx.fullName,
    email: ctx.email,
    locale: ctx.locale,
    officeId: ctx.officeId,
    departmentId: ctx.departmentId,
    employeeId: ctx.employeeId,
    roles: ctx.roles,
    permissions: [...ctx.permissions].sort(),
    dataScope: ctx.dataScope,
    clearanceLevel: ctx.clearanceLevel,
    mustChangePassword: ctx.mustChangePassword,
  };
}

async function respondWithSession(res, user, tokens) {
  res.cookie(COOKIE_NAME, tokens.refreshToken, cookieOptions(tokens.refreshExpiresAt));
  const ctx = await loadUserContext(user.id);
  res.json({ accessToken: tokens.accessToken, user: serializeContext(ctx) });
}

const loginSchema = z.object({ email: z.string().email().max(150), password: z.string().min(1).max(200) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1).max(200) });
const profileSchema = z.object({
  fullName: z.string().min(2).max(150).optional(),
  phone: z.string().max(30).nullable().optional(),
  locale: z.enum(['ar', 'en']).optional(),
});

module.exports = {
  async login(req, res) {
    const { email, password } = loginSchema.parse(req.body);
    const { user, tokens } = await authService.login(email, password, req);
    await respondWithSession(res, user, tokens);
  },

  async refresh(req, res) {
    const { user, tokens } = await authService.refresh(req.cookies[COOKIE_NAME], req);
    await respondWithSession(res, user, tokens);
  },

  async logout(req, res) {
    await authService.logout(req.cookies[COOKIE_NAME], req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions(), expires: undefined });
    res.json({ success: true });
  },

  async me(req, res) {
    res.json({ user: serializeContext(req.user) });
  },

  async updateProfile(req, res) {
    const data = profileSchema.parse(req.body);
    const user = await db.User.findByPk(req.user.id);
    const before = user.toJSON();
    await user.update(data);
    await audit.log(req, 'user.profile_updated', 'User', user.id, audit.diff(before, user.toJSON()));
    const ctx = await loadUserContext(user.id);
    res.json({ user: serializeContext(ctx) });
  },

  async changePassword(req, res) {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const tokens = await authService.changePassword(req.user.id, currentPassword, newPassword, req);
    const user = await db.User.findByPk(req.user.id);
    await respondWithSession(res, user, tokens);
  },

  serializeContext,
  COOKIE_NAME,
};
