'use strict';
/**
 * Starts a local PostgreSQL server for development without installing PostgreSQL
 * (uses the `embedded-postgres` npm package). Data is stored in backend/.pgdata.
 *
 * Usage: npm run db:local     (keep this terminal open)
 * Then in another terminal:  npm run db:migrate && npm run db:seed && npm run dev
 *
 * Default connection: postgres://postgres:postgres@localhost:5432/samar_os
 */
const path = require('path');
const fs = require('fs');

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const port = parseInt(process.env.LOCAL_DB_PORT || '5432', 10);
  const dataDir = path.join(__dirname, '..', '.pgdata');
  const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });

  if (fresh) {
    console.log('Initialising new local PostgreSQL cluster in', dataDir);
    await pg.initialise();
  }
  await pg.start();
  try {
    await pg.createDatabase('samar_os');
    console.log('Created database samar_os');
  } catch (e) {
    // already exists
  }
  console.log(`\n✅ PostgreSQL running: postgres://postgres:postgres@localhost:${port}/samar_os`);
  console.log('Press Ctrl+C to stop.\n');

  const stop = async () => {
    console.log('\nStopping PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
