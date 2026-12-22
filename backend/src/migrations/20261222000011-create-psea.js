'use strict';
/** Auto-generated initial schema snapshot for domain: psea. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Complaints', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      referenceCode: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      channel: { type: Sequelize.ENUM('hotline', 'email', 'in_person', 'complaint_box', 'online_form', 'community_meeting', 'other'), allowNull: false, defaultValue: "hotline" },
      category: { type: Sequelize.ENUM('sea', 'abuse', 'fraud', 'misconduct', 'service_quality', 'discrimination', 'other'), allowNull: false, defaultValue: "other" },
      sensitivity: { type: Sequelize.ENUM('sensitive', 'non_sensitive'), allowNull: false, defaultValue: "sensitive" },
      receivedAt: { type: Sequelize.DATE, allowNull: false },
      isAnonymous: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      complainantNameEnc: { type: Sequelize.TEXT, allowNull: true },
      complainantContactEnc: { type: Sequelize.TEXT, allowNull: true },
      complainantGender: { type: Sequelize.ENUM('male', 'female'), allowNull: true },
      complainantAgeGroup: { type: Sequelize.ENUM('under_18', '18_35', '36_59', '60_plus', 'unknown'), allowNull: false, defaultValue: "unknown" },
      governorate: { type: Sequelize.STRING(60), allowNull: true },
      descriptionEnc: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('received', 'under_review', 'referred_to_case', 'closed', 'rejected'), allowNull: false, defaultValue: "received" },
      officeId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      receivedById: { type: Sequelize.UUID, allowNull: true },
      closedAt: { type: Sequelize.DATE, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Complaints', ['status'], { name: 'complaints_status_idx' });
    await queryInterface.addIndex('Complaints', ['category'], { name: 'complaints_category_idx' });
    await queryInterface.createTable('Cases', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      caseNumber: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      complaintId: { type: Sequelize.UUID, allowNull: true },
      title: { type: Sequelize.STRING(250), allowNull: false },
      caseManagerId: { type: Sequelize.UUID, allowNull: true },
      priority: { type: Sequelize.ENUM('low', 'medium', 'high', 'critical'), allowNull: false, defaultValue: "medium" },
      status: { type: Sequelize.ENUM('open', 'investigating', 'action_taken', 'referred', 'closed'), allowNull: false, defaultValue: "open" },
      openedAt: { type: Sequelize.DATE, allowNull: false },
      responseDeadline: { type: Sequelize.DATEONLY, allowNull: true },
      closedAt: { type: Sequelize.DATE, allowNull: true },
      closureReason: { type: Sequelize.TEXT, allowNull: true },
      survivorSupportProvided: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      summaryEnc: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('CaseActions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      caseId: { type: Sequelize.UUID, allowNull: false },
      actionDate: { type: Sequelize.DATE, allowNull: false },
      actionType: { type: Sequelize.STRING(100), allowNull: false },
      notesEnc: { type: Sequelize.TEXT, allowNull: true },
      performedById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.createTable('Referrals', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      caseId: { type: Sequelize.UUID, allowNull: false },
      referredTo: { type: Sequelize.STRING(200), allowNull: false },
      serviceType: { type: Sequelize.ENUM('medical', 'psychosocial', 'legal', 'safety', 'livelihood', 'other'), allowNull: false, defaultValue: "other" },
      referralDate: { type: Sequelize.DATEONLY, allowNull: false },
      consentObtained: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      status: { type: Sequelize.ENUM('pending', 'accepted', 'completed', 'declined'), allowNull: false, defaultValue: "pending" },
      feedback: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Referrals');
    await queryInterface.dropTable('CaseActions');
    await queryInterface.dropTable('Cases');
    await queryInterface.dropTable('Complaints');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_channel";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_category";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_sensitivity";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_complainantGender";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_complainantAgeGroup";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Complaints_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Cases_priority";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Cases_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Referrals_serviceType";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Referrals_status";');
  },
};
