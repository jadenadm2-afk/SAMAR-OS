'use strict';
/** Auto-generated initial schema snapshot for domain: programs. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Programs', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      nameAr: { type: Sequelize.STRING(200), allowNull: false },
      nameEn: { type: Sequelize.STRING(200), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      sector: { type: Sequelize.STRING(60), allowNull: true },
      managerId: { type: Sequelize.UUID, allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.ENUM('planning', 'active', 'completed', 'suspended', 'closed'), allowNull: false, defaultValue: "planning" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Projects', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      nameAr: { type: Sequelize.STRING(250), allowNull: false },
      nameEn: { type: Sequelize.STRING(250), allowNull: true },
      programId: { type: Sequelize.UUID, allowNull: true },
      donorId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      managerId: { type: Sequelize.UUID, allowNull: true },
      sector: { type: Sequelize.STRING(60), allowNull: true },
      governorates: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      locations: { type: Sequelize.TEXT, allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      budget: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      objectives: { type: Sequelize.TEXT, allowNull: true },
      expectedResults: { type: Sequelize.TEXT, allowNull: true },
      beneficiariesTarget: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      beneficiariesReached: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      progress: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      status: { type: Sequelize.ENUM('pipeline', 'planning', 'active', 'on_hold', 'completed', 'closed', 'cancelled'), allowNull: false, defaultValue: "planning" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Projects', ['programId'], { name: 'projects_programid_idx' });
    await queryInterface.addIndex('Projects', ['officeId'], { name: 'projects_officeid_idx' });
    await queryInterface.addIndex('Projects', ['status'], { name: 'projects_status_idx' });
    await queryInterface.createTable('Activities', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      projectId: { type: Sequelize.UUID, allowNull: false },
      code: { type: Sequelize.STRING(30), allowNull: true },
      nameAr: { type: Sequelize.STRING(250), allowNull: false },
      nameEn: { type: Sequelize.STRING(250), allowNull: true },
      description: { type: Sequelize.TEXT, allowNull: true },
      responsibleId: { type: Sequelize.UUID, allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      plannedBudget: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      location: { type: Sequelize.STRING(200), allowNull: true },
      outputs: { type: Sequelize.TEXT, allowNull: true },
      progress: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      status: { type: Sequelize.ENUM('not_started', 'in_progress', 'completed', 'delayed', 'cancelled'), allowNull: false, defaultValue: "not_started" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Activities', ['projectId'], { name: 'activities_projectid_idx' });
    await queryInterface.createTable('ProjectRisks', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      projectId: { type: Sequelize.UUID, allowNull: false },
      title: { type: Sequelize.STRING(250), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      category: { type: Sequelize.STRING(60), allowNull: true },
      likelihood: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 3 },
      impact: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 3 },
      mitigation: { type: Sequelize.TEXT, allowNull: true },
      ownerId: { type: Sequelize.UUID, allowNull: true },
      status: { type: Sequelize.ENUM('open', 'mitigated', 'occurred', 'closed'), allowNull: false, defaultValue: "open" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Tasks', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      title: { type: Sequelize.STRING(250), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      activityId: { type: Sequelize.UUID, allowNull: true },
      decisionId: { type: Sequelize.UUID, allowNull: true },
      assigneeId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      priority: { type: Sequelize.ENUM('low', 'medium', 'high', 'urgent'), allowNull: false, defaultValue: "medium" },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      dueDate: { type: Sequelize.DATEONLY, allowNull: true },
      status: { type: Sequelize.ENUM('todo', 'in_progress', 'review', 'done', 'cancelled'), allowNull: false, defaultValue: "todo" },
      progress: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      completedAt: { type: Sequelize.DATE, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Tasks', ['assigneeId'], { name: 'tasks_assigneeid_idx' });
    await queryInterface.addIndex('Tasks', ['status', 'dueDate'], { name: 'tasks_status_duedate_idx' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Tasks');
    await queryInterface.dropTable('ProjectRisks');
    await queryInterface.dropTable('Activities');
    await queryInterface.dropTable('Projects');
    await queryInterface.dropTable('Programs');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Programs_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Projects_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Activities_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_ProjectRisks_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Tasks_priority";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Tasks_status";');
  },
};
