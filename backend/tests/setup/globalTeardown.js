'use strict';

module.exports = async function globalTeardown() {
  if (globalThis.__SAMAR_PG__) {
    // pg_ctl stop can hang on Windows; never block the test run for more than 10s.
    await Promise.race([globalThis.__SAMAR_PG__.stop().catch(() => {}), new Promise((r) => setTimeout(r, 10000))]);
  }
};
