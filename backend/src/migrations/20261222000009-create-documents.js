'use strict';
/** Auto-generated initial schema snapshot for domain: documents. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Documents', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      title: { type: Sequelize.STRING(250), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      category: { type: Sequelize.ENUM('policy', 'agreement', 'report', 'correspondence_in', 'correspondence_out', 'contract', 'financial', 'hr', 'project', 'minutes', 'other'), allowNull: false, defaultValue: "other" },
      confidentiality: { type: Sequelize.ENUM('public', 'internal', 'confidential', 'restricted'), allowNull: false, defaultValue: "internal" },
      referenceNumber: { type: Sequelize.STRING(60), allowNull: true },
      sender: { type: Sequelize.STRING(200), allowNull: true },
      recipient: { type: Sequelize.STRING(200), allowNull: true },
      correspondenceDate: { type: Sequelize.DATEONLY, allowNull: true },
      tags: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      entityType: { type: Sequelize.STRING(60), allowNull: true },
      entityId: { type: Sequelize.STRING(60), allowNull: true },
      currentVersion: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      fileName: { type: Sequelize.STRING(255), allowNull: true },
      mimeType: { type: Sequelize.STRING(120), allowNull: true },
      size: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      storagePath: { type: Sequelize.STRING(400), allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Documents', ['category'], { name: 'documents_category_idx' });
    await queryInterface.addIndex('Documents', ['entityType', 'entityId'], { name: 'documents_entitytype_entityid_idx' });
    await queryInterface.createTable('DocumentVersions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      documentId: { type: Sequelize.UUID, allowNull: false },
      version: { type: Sequelize.INTEGER, allowNull: false },
      fileName: { type: Sequelize.STRING(255), allowNull: false },
      mimeType: { type: Sequelize.STRING(120), allowNull: true },
      size: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      storagePath: { type: Sequelize.STRING(400), allowNull: false },
      checksum: { type: Sequelize.STRING(128), allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      uploadedById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('DocumentVersions', ['documentId', 'version'], { name: 'documentversions_documentid_version_uq', unique: true });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('DocumentVersions');
    await queryInterface.dropTable('Documents');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Documents_category";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Documents_confidentiality";');
  },
};
