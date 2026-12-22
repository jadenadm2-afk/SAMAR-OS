'use strict';
/** Auto-generated initial schema snapshot for domain: partners. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Donors', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      name: { type: Sequelize.STRING(200), allowNull: false },
      nameAr: { type: Sequelize.STRING(200), allowNull: true },
      type: { type: Sequelize.ENUM('un_agency', 'ingo', 'government', 'foundation', 'private_sector', 'individual', 'other'), allowNull: false, defaultValue: "other" },
      country: { type: Sequelize.STRING(80), allowNull: true },
      contactPerson: { type: Sequelize.STRING(150), allowNull: true },
      email: { type: Sequelize.STRING(150), allowNull: true },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      website: { type: Sequelize.STRING(200), allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      status: { type: Sequelize.ENUM('active', 'inactive'), allowNull: false, defaultValue: "active" },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Partners', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      name: { type: Sequelize.STRING(200), allowNull: false },
      nameAr: { type: Sequelize.STRING(200), allowNull: true },
      type: { type: Sequelize.ENUM('local_ngo', 'ingo', 'government', 'community', 'private_sector', 'academic', 'other'), allowNull: false, defaultValue: "local_ngo" },
      sector: { type: Sequelize.STRING(60), allowNull: true },
      governorate: { type: Sequelize.STRING(60), allowNull: true },
      contactPerson: { type: Sequelize.STRING(150), allowNull: true },
      email: { type: Sequelize.STRING(150), allowNull: true },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      status: { type: Sequelize.ENUM('active', 'inactive'), allowNull: false, defaultValue: "active" },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Agreements', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      title: { type: Sequelize.STRING(250), allowNull: false },
      type: { type: Sequelize.ENUM('grant', 'mou', 'partnership', 'subgrant', 'service', 'other'), allowNull: false, defaultValue: "grant" },
      donorId: { type: Sequelize.UUID, allowNull: true },
      partnerId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      status: { type: Sequelize.ENUM('draft', 'active', 'expired', 'terminated', 'closed'), allowNull: false, defaultValue: "draft" },
      obligations: { type: Sequelize.TEXT, allowNull: true },
      reportingSchedule: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      nextReportDue: { type: Sequelize.DATEONLY, allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Agreements', ['endDate'], { name: 'agreements_enddate_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Agreements');
    await queryInterface.dropTable('Partners');
    await queryInterface.dropTable('Donors');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Donors_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Donors_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Partners_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Partners_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Agreements_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Agreements_status";');
  },
};
