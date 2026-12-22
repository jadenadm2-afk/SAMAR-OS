'use strict';
/**
 * Jest global setup: provides a clean PostgreSQL database for integration tests.
 * - If TEST_DATABASE_URL is set, it is used as-is (e.g. CI service container).
 * - Otherwise an embedded PostgreSQL is started on port 5433 in backend/.pgdata-test.
 * Then all migrations and the base (roles/permissions) seeder are applied.
 */
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

module.exports = async function globalSetup() {
  const backendDir = path.join(__dirname, '..', '..');
  process.env.NODE_ENV = 'test';

  if (!process.env.TEST_DATABASE_URL) {
    const { default: EmbeddedPostgres } = await import('embedded-postgres');
    const dataDir = path.join(backendDir, '.pgdata-test');
    fs.rmSync(dataDir, { recursive: true, force: true });
    const pg = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: 'postgres',
      password: 'postgres',
      port: 5433,
      persistent: false,
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      onLog: () => {},
      onError: () => {},
    });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('samar_os_test');
    globalThis.__SAMAR_PG__ = pg;
    process.env.TEST_DATABASE_URL = 'postgres://postgres:postgres@localhost:5433/samar_os_test';
  }

  const env = { ...process.env, NODE_ENV: 'test' };
  const cli = `"${process.execPath}" "${require.resolve('sequelize-cli/lib/sequelize')}"`;
  execSync(`${cli} db:migrate`, { cwd: backendDir, env, stdio: 'pipe' });
  execSync(`${cli} db:seed --seed 20261222000001-roles-permissions.js`, { cwd: backendDir, env, stdio: 'pipe' });
};
