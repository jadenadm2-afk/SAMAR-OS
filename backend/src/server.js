'use strict';
const config = require('./config');
const db = require('./models');
const { createApp } = require('./app');
const { syncPermissions } = require('./services/rbac.service');
const scheduler = require('./services/scheduler.service');

async function start() {
  await db.sequelize.authenticate();
  // Make sure newly added permissions exist after each deployment (never alters role grants).
  await syncPermissions();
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
