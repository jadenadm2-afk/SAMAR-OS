'use strict';
/** Auto-generated initial schema snapshot for domain: system. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Sequences', {
      key: { type: Sequelize.STRING(60), allowNull: false, primaryKey: true },
      value: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.createTable('Settings', {
      key: { type: Sequelize.STRING(80), allowNull: false, primaryKey: true },
      value: { type: Sequelize.JSONB, allowNull: true, defaultValue: null },
      updatedById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Settings');
    await queryInterface.dropTable('Sequences');
  },
};
