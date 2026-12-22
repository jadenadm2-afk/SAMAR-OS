'use strict';
/**
 * Creates the initial System Administrator account.
 * Production: SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are REQUIRED; the account is
 * flagged mustChangePassword so the password is rotated at first login.
 */
module.exports = {
  async up() {
    const config = require('../config');
    const db = require('../models');
    const { hashPassword, validatePasswordPolicy } = require('../services/auth.service');

    const email = (process.env.SEED_ADMIN_EMAIL || (config.isProd ? '' : 'admin@samar.org')).toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD || (config.isProd ? '' : 'Admin@Samar2026');
    if (!email || !password) throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required in production');
    validatePasswordPolicy(password);

    const existing = await db.User.findOne({ where: { email }, paranoid: false });
    if (existing) return;
    const role = await db.Role.findOne({ where: { key: 'system_admin' } });
    const user = await db.User.create({
      fullName: 'مسؤول النظام',
      email,
      passwordHash: await hashPassword(password),
      locale: 'ar',
      mustChangePassword: config.isProd,
    });
    await user.addRole(role);
  },

  async down() {
    const db = require('../models');
    const email = (process.env.SEED_ADMIN_EMAIL || 'admin@samar.org').toLowerCase();
    await db.User.destroy({ where: { email }, force: true });
  },
};
