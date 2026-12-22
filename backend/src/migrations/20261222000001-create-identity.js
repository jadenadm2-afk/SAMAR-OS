'use strict';
/** Auto-generated initial schema snapshot for domain: identity. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Users', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      fullName: { type: Sequelize.STRING(150), allowNull: false },
      email: { type: Sequelize.STRING(150), allowNull: false, unique: true },
      passwordHash: { type: Sequelize.STRING(255), allowNull: false },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      locale: { type: Sequelize.ENUM('ar', 'en'), allowNull: false, defaultValue: "ar" },
      isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      departmentId: { type: Sequelize.UUID, allowNull: true },
      lastLoginAt: { type: Sequelize.DATE, allowNull: true },
      failedLoginAttempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      lockedUntil: { type: Sequelize.DATE, allowNull: true },
      mustChangePassword: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      passwordChangedAt: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Roles', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      key: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      nameAr: { type: Sequelize.STRING(120), allowNull: false },
      nameEn: { type: Sequelize.STRING(120), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      dataScope: { type: Sequelize.ENUM('all', 'office', 'department', 'own'), allowNull: false, defaultValue: "own" },
      clearanceLevel: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1 },
      isSystem: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.createTable('Permissions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      key: { type: Sequelize.STRING(80), allowNull: false, unique: true },
      module: { type: Sequelize.STRING(40), allowNull: false },
      action: { type: Sequelize.STRING(40), allowNull: false },
      descriptionAr: { type: Sequelize.STRING(200), allowNull: true },
      descriptionEn: { type: Sequelize.STRING(200), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.createTable('RolePermissions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      roleId: { type: Sequelize.UUID, allowNull: false },
      permissionId: { type: Sequelize.UUID, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('RolePermissions', ['roleId', 'permissionId'], { name: 'rolepermissions_roleid_permissionid_uq', unique: true });
    await queryInterface.createTable('UserRoles', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      userId: { type: Sequelize.UUID, allowNull: false },
      roleId: { type: Sequelize.UUID, allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('UserRoles', ['userId', 'roleId'], { name: 'userroles_userid_roleid_uq', unique: true });
    await queryInterface.createTable('RefreshTokens', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      userId: { type: Sequelize.UUID, allowNull: false },
      tokenHash: { type: Sequelize.STRING(128), allowNull: false, unique: true },
      expiresAt: { type: Sequelize.DATE, allowNull: false },
      revokedAt: { type: Sequelize.DATE, allowNull: true },
      replacedByHash: { type: Sequelize.STRING(128), allowNull: true },
      ip: { type: Sequelize.STRING(64), allowNull: true },
      userAgent: { type: Sequelize.STRING(300), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('RefreshTokens', ['userId'], { name: 'refreshtokens_userid_idx' });
    await queryInterface.createTable('AuditLogs', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      userId: { type: Sequelize.UUID, allowNull: true },
      action: { type: Sequelize.STRING(60), allowNull: false },
      entity: { type: Sequelize.STRING(80), allowNull: true },
      entityId: { type: Sequelize.STRING(80), allowNull: true },
      changes: { type: Sequelize.JSONB, allowNull: true, defaultValue: null },
      ip: { type: Sequelize.STRING(64), allowNull: true },
      userAgent: { type: Sequelize.STRING(300), allowNull: true },
      isSensitive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('AuditLogs', ['entity', 'entityId'], { name: 'auditlogs_entity_entityid_idx' });
    await queryInterface.addIndex('AuditLogs', ['userId'], { name: 'auditlogs_userid_idx' });
    await queryInterface.addIndex('AuditLogs', ['createdAt'], { name: 'auditlogs_createdat_idx' });
    await queryInterface.createTable('Notifications', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      userId: { type: Sequelize.UUID, allowNull: false },
      type: { type: Sequelize.STRING(60), allowNull: false },
      titleAr: { type: Sequelize.STRING(250), allowNull: false },
      titleEn: { type: Sequelize.STRING(250), allowNull: false },
      body: { type: Sequelize.TEXT, allowNull: true },
      link: { type: Sequelize.STRING(300), allowNull: true },
      entity: { type: Sequelize.STRING(80), allowNull: true },
      entityId: { type: Sequelize.STRING(80), allowNull: true },
      isRead: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      readAt: { type: Sequelize.DATE, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('Notifications', ['userId', 'isRead'], { name: 'notifications_userid_isread_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Notifications');
    await queryInterface.dropTable('AuditLogs');
    await queryInterface.dropTable('RefreshTokens');
    await queryInterface.dropTable('UserRoles');
    await queryInterface.dropTable('RolePermissions');
    await queryInterface.dropTable('Permissions');
    await queryInterface.dropTable('Roles');
    await queryInterface.dropTable('Users');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Users_locale";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Roles_dataScope";');
  },
};
