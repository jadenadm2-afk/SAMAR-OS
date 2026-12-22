'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Program = sequelize.define(
    'Program',
    {
      ...h.pk(),
      code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      nameAr: h.reqStr(200),
      nameEn: h.str(200),
      description: h.text(),
      sector: h.str(60),
      managerId: h.fk(),
      startDate: h.date(),
      endDate: h.date(),
      status: h.en('programStatus', 'planning'),
      createdById: h.fk(),
    },
    { tableName: 'Programs', paranoid: true }
  );

  const Project = sequelize.define(
    'Project',
    {
      ...h.pk(),
      code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      nameAr: h.reqStr(250),
      nameEn: h.str(250),
      programId: h.fk(),
      donorId: h.fk(),
      officeId: h.fk(),
      managerId: h.fk(),
      sector: h.str(60),
      governorates: h.json([]),
      locations: h.text(),
      startDate: h.date(),
      endDate: h.date(),
      budget: h.money(false),
      currency: h.currency(),
      objectives: h.text(),
      expectedResults: h.text(),
      beneficiariesTarget: h.int(),
      beneficiariesReached: h.int(),
      progress: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0, max: 100 } },
      status: h.en('projectStatus', 'planning'),
      createdById: h.fk(),
    },
    { tableName: 'Projects', paranoid: true, indexes: [{ fields: ['programId'] }, { fields: ['officeId'] }, { fields: ['status'] }] }
  );

  const Activity = sequelize.define(
    'Activity',
    {
      ...h.pk(),
      projectId: h.fk(false),
      code: h.str(30),
      nameAr: h.reqStr(250),
      nameEn: h.str(250),
      description: h.text(),
      responsibleId: h.fk(),
      startDate: h.date(),
      endDate: h.date(),
      plannedBudget: h.money(true),
      location: h.str(200),
      outputs: h.text(),
      progress: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0, max: 100 } },
      status: h.en('activityStatus', 'not_started'),
      createdById: h.fk(),
    },
    { tableName: 'Activities', paranoid: true, indexes: [{ fields: ['projectId'] }] }
  );

  const ProjectRisk = sequelize.define(
    'ProjectRisk',
    {
      ...h.pk(),
      projectId: h.fk(false),
      title: h.reqStr(250),
      description: h.text(),
      category: h.str(60),
      likelihood: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3, validate: { min: 1, max: 5 } },
      impact: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3, validate: { min: 1, max: 5 } },
      mitigation: h.text(),
      ownerId: h.fk(),
      status: h.en('riskStatus', 'open'),
      createdById: h.fk(),
    },
    { tableName: 'ProjectRisks', paranoid: true }
  );

  const Task = sequelize.define(
    'Task',
    {
      ...h.pk(),
      title: h.reqStr(250),
      description: h.text(),
      projectId: h.fk(),
      activityId: h.fk(),
      decisionId: h.fk(),
      assigneeId: h.fk(),
      officeId: h.fk(),
      priority: h.en('taskPriority', 'medium'),
      startDate: h.date(),
      dueDate: h.date(),
      status: h.en('taskStatus', 'todo'),
      progress: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0, max: 100 } },
      completedAt: h.datetime(),
      createdById: h.fk(),
    },
    { tableName: 'Tasks', paranoid: true, indexes: [{ fields: ['assigneeId'] }, { fields: ['status', 'dueDate'] }] }
  );

  Program.associate = (m) => {
    Program.belongsTo(m.User, { foreignKey: 'managerId', as: 'manager' });
    Program.hasMany(m.Project, { foreignKey: 'programId', as: 'projects' });
  };
  Project.associate = (m) => {
    Project.belongsTo(m.Program, { foreignKey: 'programId', as: 'program' });
    Project.belongsTo(m.Donor, { foreignKey: 'donorId', as: 'donor' });
    Project.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Project.belongsTo(m.User, { foreignKey: 'managerId', as: 'manager' });
    Project.hasMany(m.Activity, { foreignKey: 'projectId', as: 'activities' });
    Project.hasMany(m.ProjectRisk, { foreignKey: 'projectId', as: 'risks' });
    Project.hasMany(m.Indicator, { foreignKey: 'projectId', as: 'indicators' });
  };
  Activity.associate = (m) => {
    Activity.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project', onDelete: 'CASCADE' });
    Activity.belongsTo(m.User, { foreignKey: 'responsibleId', as: 'responsible' });
  };
  ProjectRisk.associate = (m) => {
    ProjectRisk.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project', onDelete: 'CASCADE' });
    ProjectRisk.belongsTo(m.User, { foreignKey: 'ownerId', as: 'owner' });
  };
  Task.associate = (m) => {
    Task.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Task.belongsTo(m.Activity, { foreignKey: 'activityId', as: 'activity' });
    Task.belongsTo(m.Decision, { foreignKey: 'decisionId', as: 'decision' });
    Task.belongsTo(m.User, { foreignKey: 'assigneeId', as: 'assignee' });
    Task.belongsTo(m.User, { foreignKey: 'createdById', as: 'createdBy' });
    Task.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
  };

  return { Program, Project, Activity, ProjectRisk, Task };
};
