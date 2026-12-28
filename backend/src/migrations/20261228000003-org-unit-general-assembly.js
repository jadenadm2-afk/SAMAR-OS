'use strict';
/** Adds the General Assembly level to the organizational unit types. */
module.exports = {
  async up(qi) {
    await qi.sequelize.query(`ALTER TYPE "enum_OrganizationUnits_type" ADD VALUE IF NOT EXISTS 'general_assembly' BEFORE 'board'`);
  },
  async down() {
    // PostgreSQL cannot drop a single enum value safely; intentionally a no-op.
  },
};
