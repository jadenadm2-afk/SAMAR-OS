'use strict';
const db = require('../models');

/**
 * Atomically allocate the next number for a prefix/year and return a formatted reference.
 * Example: nextReference('TRX') => 'TRX-2026-00001'
 */
async function nextReference(prefix, { transaction, year = new Date().getFullYear(), pad = 5 } = {}) {
  const key = `${prefix}-${year}`;
  const [rows] = await db.sequelize.query(
    `INSERT INTO "Sequences" ("key", "value", "createdAt", "updatedAt") VALUES (:key, 1, now(), now())
     ON CONFLICT ("key") DO UPDATE SET "value" = "Sequences"."value" + 1, "updatedAt" = now()
     RETURNING "value"`,
    { replacements: { key }, transaction }
  );
  return `${prefix}-${year}-${String(rows[0].value).padStart(pad, '0')}`;
}

module.exports = { nextReference };
