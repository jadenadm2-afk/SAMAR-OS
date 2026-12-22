'use strict';
/** Auto-generated initial schema snapshot for domain: meetings. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Meetings', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      title: { type: Sequelize.STRING(250), allowNull: false },
      type: { type: Sequelize.ENUM('board', 'management', 'department', 'project', 'partners', 'other'), allowNull: false, defaultValue: "management" },
      scheduledAt: { type: Sequelize.DATE, allowNull: false },
      durationMinutes: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 60 },
      location: { type: Sequelize.STRING(200), allowNull: true },
      isOnline: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      link: { type: Sequelize.STRING(400), allowNull: true },
      organizerId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      participants: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      externalParticipants: { type: Sequelize.TEXT, allowNull: true },
      agenda: { type: Sequelize.TEXT, allowNull: true },
      minutes: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('scheduled', 'held', 'postponed', 'cancelled'), allowNull: false, defaultValue: "scheduled" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Meetings', ['scheduledAt'], { name: 'meetings_scheduledat_idx' });
    await queryInterface.createTable('Decisions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      meetingId: { type: Sequelize.UUID, allowNull: true },
      number: { type: Sequelize.STRING(30), allowNull: true },
      type: { type: Sequelize.ENUM('decision', 'recommendation'), allowNull: false, defaultValue: "decision" },
      title: { type: Sequelize.STRING(300), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      responsibleId: { type: Sequelize.UUID, allowNull: true },
      dueDate: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.ENUM('pending', 'in_progress', 'implemented', 'cancelled'), allowNull: false, defaultValue: "pending" },
      followUpNotes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Decisions');
    await queryInterface.dropTable('Meetings');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Meetings_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Meetings_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Decisions_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Decisions_status";');
  },
};
