'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../models');
const audit = require('./audit.service');
const { sha256, randomToken } = require('../utils/crypto');
const { AppError, unauthorized, badRequest } = require('../utils/errors');

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 4);

function validatePasswordPolicy(password) {
  const errors = [];
  if (!password || password.length < config.security.passwordMinLength) {
    errors.push(`Password must be at least ${config.security.passwordMinLength} characters`);
  }
  if (!/[a-z]/.test(password || '')) errors.push('Password must contain a lowercase letter');
  if (!/[A-Z]/.test(password || '')) errors.push('Password must contain an uppercase letter');
  if (!/[0-9]/.test(password || '')) errors.push('Password must contain a digit');
  if (errors.length) throw new AppError(422, 'Weak password', 'WEAK_PASSWORD', errors.map((m) => ({ field: 'password', message: m })));
}

const hashPassword = (password) => bcrypt.hash(password, config.security.bcryptRounds);

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, typ: 'access' }, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessTtl,
    issuer: 'samar-os',
  });
}

async function issueTokens(user, req, transaction) {
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + config.jwt.refreshTtlDays * 24 * 3600 * 1000);
  await db.RefreshToken.create(
    {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt,
      ip: req ? req.ip : null,
      userAgent: req ? String(req.headers['user-agent'] || '').slice(0, 300) : null,
    },
    { transaction }
  );
  return { accessToken: signAccessToken(user), refreshToken, refreshExpiresAt: expiresAt };
}

async function login(email, password, req) {
  const user = await db.User.scope('withPassword').findOne({ where: { email: String(email).toLowerCase().trim() } });
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH); // equalize timing
    await audit.log(req, 'auth.login_failed', 'User', null, { email });
    throw unauthorized('Invalid email or password');
  }
  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    await audit.log(req, 'auth.login_locked', 'User', user.id, null, { userId: user.id });
    throw new AppError(423, 'Account temporarily locked due to failed login attempts', 'ACCOUNT_LOCKED');
  }
  if (!user.isActive) {
    throw new AppError(403, 'Account is disabled', 'ACCOUNT_DISABLED');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    const updates = { failedLoginAttempts: attempts };
    if (attempts >= config.security.maxFailedLogins) {
      updates.lockedUntil = new Date(Date.now() + config.security.lockMinutes * 60 * 1000);
      updates.failedLoginAttempts = 0;
    }
    await user.update(updates);
    await audit.log(req, 'auth.login_failed', 'User', user.id, { attempts }, { userId: user.id });
    throw unauthorized('Invalid email or password');
  }
  await user.update({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() });
  const tokens = await issueTokens(user, req);
  await audit.log(req, 'auth.login', 'User', user.id, null, { userId: user.id });
  return { user, tokens };
}

async function refresh(refreshToken, req) {
  if (!refreshToken) throw unauthorized('No refresh token');
  const record = await db.RefreshToken.findOne({ where: { tokenHash: sha256(refreshToken) } });
  if (!record) throw unauthorized('Invalid refresh token');
  if (record.revokedAt) {
    // Token reuse detected: revoke every session of this user.
    await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId: record.userId, revokedAt: null } });
    await audit.log(req, 'auth.refresh_reuse_detected', 'User', record.userId, null, { userId: record.userId });
    throw unauthorized('Session revoked');
  }
  if (new Date(record.expiresAt) < new Date()) throw unauthorized('Session expired');
  const user = await db.User.findByPk(record.userId);
  if (!user || !user.isActive) throw unauthorized('Account disabled');

  return db.sequelize.transaction(async (t) => {
    const tokens = await issueTokens(user, req, t);
    await record.update({ revokedAt: new Date(), replacedByHash: sha256(tokens.refreshToken) }, { transaction: t });
    return { user, tokens };
  });
}

async function logout(refreshToken, req) {
  if (!refreshToken) return;
  const record = await db.RefreshToken.findOne({ where: { tokenHash: sha256(refreshToken) } });
  if (record && !record.revokedAt) {
    await record.update({ revokedAt: new Date() });
    await audit.log(req, 'auth.logout', 'User', record.userId, null, { userId: record.userId });
  }
}

async function changePassword(userId, currentPassword, newPassword, req) {
  const user = await db.User.scope('withPassword').findByPk(userId);
  if (!user) throw unauthorized();
  const ok = await bcrypt.compare(currentPassword || '', user.passwordHash);
  if (!ok) throw badRequest('Current password is incorrect');
  if (currentPassword === newPassword) throw badRequest('New password must differ from current password');
  validatePasswordPolicy(newPassword);
  await user.update({
    passwordHash: await hashPassword(newPassword),
    passwordChangedAt: new Date(),
    mustChangePassword: false,
  });
  await db.RefreshToken.update({ revokedAt: new Date() }, { where: { userId, revokedAt: null } });
  await audit.log(req, 'auth.password_changed', 'User', userId);
  return issueTokens(user, req);
}

module.exports = { login, refresh, logout, changePassword, issueTokens, hashPassword, validatePasswordPolicy };
