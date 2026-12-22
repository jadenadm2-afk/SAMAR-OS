'use strict';
/** Auto-generated initial schema snapshot for domain: meal. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Indicators', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: true },
      nameAr: { type: Sequelize.STRING(300), allowNull: false },
      nameEn: { type: Sequelize.STRING(300), allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      type: { type: Sequelize.ENUM('output', 'outcome', 'impact', 'process'), allowNull: false, defaultValue: "output" },
      unit: { type: Sequelize.STRING(50), allowNull: true },
      baseline: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      target: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      actual: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      frequency: { type: Sequelize.ENUM('monthly', 'quarterly', 'semi_annual', 'annual', 'one_time'), allowNull: false, defaultValue: "quarterly" },
      dataSource: { type: Sequelize.STRING(250), allowNull: true },
      disaggregation: { type: Sequelize.STRING(250), allowNull: true },
      responsibleId: { type: Sequelize.UUID, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Indicators', ['projectId'], { name: 'indicators_projectid_idx' });
    await queryInterface.createTable('IndicatorResults', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      indicatorId: { type: Sequelize.UUID, allowNull: false },
      periodStart: { type: Sequelize.DATEONLY, allowNull: true },
      periodEnd: { type: Sequelize.DATEONLY, allowNull: false },
      value: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      verified: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      reportedById: { type: Sequelize.UUID, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('IndicatorResults', ['indicatorId'], { name: 'indicatorresults_indicatorid_idx' });
    await queryInterface.createTable('MEALPlans', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      projectId: { type: Sequelize.UUID, allowNull: true },
      title: { type: Sequelize.STRING(250), allowNull: false },
      period: { type: Sequelize.STRING(60), allowNull: true },
      objectives: { type: Sequelize.TEXT, allowNull: true },
      methodology: { type: Sequelize.TEXT, allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      responsibleId: { type: Sequelize.UUID, allowNull: true },
      status: { type: Sequelize.ENUM('draft', 'approved', 'in_progress', 'completed'), allowNull: false, defaultValue: "draft" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('MonitoringVisits', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      projectId: { type: Sequelize.UUID, allowNull: true },
      activityId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      visitDate: { type: Sequelize.DATEONLY, allowNull: false },
      location: { type: Sequelize.STRING(200), allowNull: true },
      purpose: { type: Sequelize.TEXT, allowNull: true },
      visitorId: { type: Sequelize.UUID, allowNull: true },
      findings: { type: Sequelize.TEXT, allowNull: true },
      recommendations: { type: Sequelize.TEXT, allowNull: true },
      followUpActions: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('planned', 'completed', 'follow_up_required', 'closed'), allowNull: false, defaultValue: "planned" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Evaluations', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      projectId: { type: Sequelize.UUID, allowNull: true },
      title: { type: Sequelize.STRING(250), allowNull: false },
      type: { type: Sequelize.ENUM('baseline', 'midterm', 'final', 'rapid', 'thematic'), allowNull: false, defaultValue: "midterm" },
      evaluator: { type: Sequelize.STRING(200), allowNull: true },
      startDate: { type: Sequelize.DATEONLY, allowNull: true },
      endDate: { type: Sequelize.DATEONLY, allowNull: true },
      methodology: { type: Sequelize.TEXT, allowNull: true },
      findings: { type: Sequelize.TEXT, allowNull: true },
      recommendations: { type: Sequelize.TEXT, allowNull: true },
      lessonsLearned: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('planned', 'ongoing', 'completed'), allowNull: false, defaultValue: "planned" },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Evaluations');
    await queryInterface.dropTable('MonitoringVisits');
    await queryInterface.dropTable('MEALPlans');
    await queryInterface.dropTable('IndicatorResults');
    await queryInterface.dropTable('Indicators');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Indicators_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Indicators_frequency";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_MEALPlans_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_MonitoringVisits_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Evaluations_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Evaluations_status";');
  },
};
