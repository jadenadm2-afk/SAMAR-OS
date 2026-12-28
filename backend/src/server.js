'use strict';
const config = require('./config');
const db = require('./models');
const { createApp } = require('./app');
const { syncPermissions } = require('./services/rbac.service');
const { hashPassword, validatePasswordPolicy } = require('./services/auth.service');
const scheduler = require('./services/scheduler.service');

async function bootstrapAdminIfNeeded() {
  const count = await db.User.count({ paranoid: false });
  if (count > 0) return;
  const email = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  if (!email || !password) return;
  validatePasswordPolicy(password);
  const role = await db.Role.findOne({ where: { key: 'system_admin' } });
  const user = await db.User.create({
    fullName: 'مسؤول النظام',
    email,
    passwordHash: await hashPassword(password),
    locale: 'ar',
    mustChangePassword: true,
  });
  if (role) await user.addRole(role);
  console.log(`[SAMAR OS] Bootstrapped initial admin account: ${email}`);
}

async function start() {
  await db.sequelize.authenticate();
  // Make sure newly added permissions exist after each deployment (never alters role grants).
  await syncPermissions();
  await require('./services/approval.service').ensureDefaultWorkflows();
  await bootstrapAdminIfNeeded();
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[SAMAR OS] API listening on port ${config.port} (${config.env})`);
  });
  if (config.scheduler.enabled) scheduler.start();

  const shutdown = async (signal) => {
    console.log(`[SAMAR OS] ${signal} received, shutting down...`);
    scheduler.stop();
    server.close(async () => {
      await db.sequelize.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  console.error('[SAMAR OS] Failed to start:', err);
  process.exit(1);
});
