'use strict';
/** Auto-generated initial schema snapshot for domain: organization. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('OrganizationUnits', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: true },
      nameAr: { type: Sequelize.STRING(150), allowNull: false },
      nameEn: { type: Sequelize.STRING(150), allowNull: false },
      type: { type: Sequelize.ENUM('board', 'executive', 'directorate', 'unit'), allowNull: false, defaultValue: "unit" },
      parentId: { type: Sequelize.UUID, allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Departments', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: true },
      nameAr: { type: Sequelize.STRING(150), allowNull: false },
      nameEn: { type: Sequelize.STRING(150), allowNull: false },
      organizationUnitId: { type: Sequelize.UUID, allowNull: true },
      managerId: { type: Sequelize.UUID, allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Offices', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: true },
      nameAr: { type: Sequelize.STRING(150), allowNull: false },
      nameEn: { type: Sequelize.STRING(150), allowNull: false },
      type: { type: Sequelize.ENUM('headquarters', 'branch', 'field_office'), allowNull: false, defaultValue: "branch" },
      governorate: { type: Sequelize.STRING(60), allowNull: true },
      city: { type: Sequelize.STRING(100), allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      email: { type: Sequelize.STRING(150), allowNull: true },
      managerId: { type: Sequelize.UUID, allowNull: true },
      isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Offices');
    await queryInterface.dropTable('Departments');
    await queryInterface.dropTable('OrganizationUnits');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_OrganizationUnits_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Offices_type";');
  },
};
