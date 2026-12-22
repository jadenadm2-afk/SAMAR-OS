'use strict';
/** Base seeder: permission catalogue + default system roles (SRD §4). Idempotent. */
module.exports = {
  async up() {
    const { syncPermissions } = require('../services/rbac.service');
    await syncPermissions({ resetSystemRoles: false });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('RolePermissions', null, {});
    await queryInterface.bulkDelete('UserRoles', null, {});
    await queryInterface.bulkDelete('Roles', { isSystem: true }, {});
    await queryInterface.bulkDelete('Permissions', null, {});
  },
};
