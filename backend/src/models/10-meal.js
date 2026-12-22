'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Indicator = sequelize.define(
    'Indicator',
    {
      ...h.pk(),
      code: h.str(30),
      nameAr: h.reqStr(300),
      nameEn: h.str(300),
      projectId: h.fk(),
      type: h.en('indicatorType', 'output'),
      unit: h.str(50),
      baseline: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      target: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      actual: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      frequency: h.en('frequency', 'quarterly'),
      dataSource: h.str(250),
      disaggregation: h.str(250),
      responsibleId: h.fk(),
      createdById: h.fk(),
    },
    { tableName: 'Indicators', paranoid: true, indexes: [{ fields: ['projectId'] }] }
  );

  const IndicatorResult = sequelize.define(
    'IndicatorResult',
    {
      ...h.pk(),
      indicatorId: h.fk(false),
      periodStart: h.date(),
      periodEnd: h.date(false),
      value: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      notes: h.text(),
      verified: h.bool(false),
      reportedById: h.fk(),
      createdById: h.fk(),
    },
    { tableName: 'IndicatorResults', indexes: [{ fields: ['indicatorId'] }] }
  );

  const MEALPlan = sequelize.define(
    'MEALPlan',
    {
      ...h.pk(),
      projectId: h.fk(),
      title: h.reqStr(250),
      period: h.str(60),
      objectives: h.text(),
      methodology: h.text(),
      startDate: h.date(),
      endDate: h.date(),
      responsibleId: h.fk(),
      status: h.en('mealPlanStatus', 'draft'),
      createdById: h.fk(),
    },
    { tableName: 'MEALPlans', paranoid: true }
  );

  const MonitoringVisit = sequelize.define(
    'MonitoringVisit',
    {
      ...h.pk(),
      projectId: h.fk(),
      activityId: h.fk(),
      officeId: h.fk(),
      visitDate: h.date(false),
      location: h.str(200),
      purpose: h.text(),
      visitorId: h.fk(),
      findings: h.text(),
      recommendations: h.text(),
      followUpActions: h.text(),
      status: h.en('visitStatus', 'planned'),
      createdById: h.fk(),
    },
    { tableName: 'MonitoringVisits', paranoid: true }
  );

  const Evaluation = sequelize.define(
    'Evaluation',
    {
      ...h.pk(),
      projectId: h.fk(),
      title: h.reqStr(250),
      type: h.en('evaluationType', 'midterm'),
      evaluator: h.str(200),
      startDate: h.date(),
      endDate: h.date(),
      methodology: h.text(),
      findings: h.text(),
      recommendations: h.text(),
      lessonsLearned: h.text(),
      status: h.en('evaluationStatus', 'planned'),
      createdById: h.fk(),
    },
    { tableName: 'Evaluations', paranoid: true }
  );

  Indicator.associate = (m) => {
    Indicator.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Indicator.belongsTo(m.User, { foreignKey: 'responsibleId', as: 'responsible' });
    Indicator.hasMany(m.IndicatorResult, { foreignKey: 'indicatorId', as: 'results' });
  };
  IndicatorResult.associate = (m) => {
    IndicatorResult.belongsTo(m.Indicator, { foreignKey: 'indicatorId', as: 'indicator', onDelete: 'CASCADE' });
    IndicatorResult.belongsTo(m.User, { foreignKey: 'reportedById', as: 'reportedBy' });
  };
  MEALPlan.associate = (m) => {
    MEALPlan.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    MEALPlan.belongsTo(m.User, { foreignKey: 'responsibleId', as: 'responsible' });
  };
  MonitoringVisit.associate = (m) => {
    MonitoringVisit.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    MonitoringVisit.belongsTo(m.Activity, { foreignKey: 'activityId', as: 'activity' });
    MonitoringVisit.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    MonitoringVisit.belongsTo(m.User, { foreignKey: 'visitorId', as: 'visitor' });
  };
  Evaluation.associate = (m) => {
    Evaluation.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
  };

  return { Indicator, IndicatorResult, MEALPlan, MonitoringVisit, Evaluation };
};
