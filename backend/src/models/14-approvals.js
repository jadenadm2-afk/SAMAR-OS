'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const ApprovalWorkflow = sequelize.define(
    'ApprovalWorkflow',
    {
      ...h.pk(),
      key: { type: DataTypes.STRING(60), allowNull: false, unique: true },
      nameAr: h.reqStr(150),
      nameEn: h.reqStr(150),
      description: h.text(),
      isActive: h.bool(true),
      uniqueApprovers: h.bool(true),
      updatedById: h.fk(),
    },
    { tableName: 'ApprovalWorkflows' }
  );

  const ApprovalWorkflowStep = sequelize.define(
    'ApprovalWorkflowStep',
    {
      ...h.pk(),
      workflowId: h.fk(false),
      stepOrder: { type: DataTypes.INTEGER, allowNull: false },
      nameAr: h.reqStr(150),
      nameEn: h.reqStr(150),
      approverType: { type: DataTypes.STRING(20), allowNull: false },
      approverRef: h.reqStr(120),
      minAmount: h.num(),
      maxAmount: h.num(),
      requireSod: h.bool(true),
    },
    { tableName: 'ApprovalWorkflowSteps' }
  );

  const ApprovalRequest = sequelize.define(
    'ApprovalRequest',
    {
      ...h.pk(),
      referenceNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      workflowId: h.fk(),
      entityType: h.reqStr(60),
      entityId: h.reqStr(64),
      title: h.reqStr(250),
      requesterId: h.fk(),
      officeId: h.fk(),
      amount: h.num(),
      currency: { type: DataTypes.STRING(3), allowNull: true },
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending' },
      currentStep: h.int(0),
      steps: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      snapshot: h.json(),
      delegatedToId: h.fk(),
      submittedAt: h.datetime(),
      completedAt: h.datetime(),
    },
    { tableName: 'ApprovalRequests', indexes: [{ fields: ['status'] }, { fields: ['entityType', 'entityId'] }, { fields: ['requesterId'] }] }
  );

  const ApprovalAction = sequelize.define(
    'ApprovalAction',
    {
      ...h.pk(),
      requestId: h.fk(false),
      stepIndex: { type: DataTypes.INTEGER, allowNull: true },
      action: { type: DataTypes.STRING(20), allowNull: false },
      actorId: h.fk(),
      onBehalfOfId: h.fk(),
      toUserId: h.fk(),
      comment: h.text(),
    },
    { tableName: 'ApprovalActions', updatedAt: false }
  );

  const ApprovalDelegation = sequelize.define(
    'ApprovalDelegation',
    {
      ...h.pk(),
      fromUserId: h.fk(false),
      toUserId: h.fk(false),
      workflowId: h.fk(),
      startDate: h.date(false),
      endDate: h.date(false),
      reason: h.str(255),
      isActive: h.bool(true),
      createdById: h.fk(),
    },
    { tableName: 'ApprovalDelegations' }
  );

  ApprovalWorkflow.associate = (m) => {
    ApprovalWorkflow.hasMany(m.ApprovalWorkflowStep, { foreignKey: 'workflowId', as: 'steps', onDelete: 'CASCADE' });
  };
  ApprovalWorkflowStep.associate = (m) => {
    ApprovalWorkflowStep.belongsTo(m.ApprovalWorkflow, { foreignKey: 'workflowId', as: 'workflow' });
  };
  ApprovalRequest.associate = (m) => {
    ApprovalRequest.belongsTo(m.ApprovalWorkflow, { foreignKey: 'workflowId', as: 'workflow', constraints: false });
    ApprovalRequest.belongsTo(m.User, { foreignKey: 'requesterId', as: 'requester', constraints: false });
    ApprovalRequest.hasMany(m.ApprovalAction, { foreignKey: 'requestId', as: 'actions', onDelete: 'CASCADE' });
  };
  ApprovalAction.associate = (m) => {
    ApprovalAction.belongsTo(m.User, { foreignKey: 'actorId', as: 'actor', constraints: false });
    ApprovalAction.belongsTo(m.User, { foreignKey: 'toUserId', as: 'toUser', constraints: false });
    ApprovalAction.belongsTo(m.User, { foreignKey: 'onBehalfOfId', as: 'onBehalfOf', constraints: false });
  };
  ApprovalDelegation.associate = (m) => {
    ApprovalDelegation.belongsTo(m.User, { foreignKey: 'fromUserId', as: 'fromUser', constraints: false });
    ApprovalDelegation.belongsTo(m.User, { foreignKey: 'toUserId', as: 'toUser', constraints: false });
  };

  return { ApprovalWorkflow, ApprovalWorkflowStep, ApprovalRequest, ApprovalAction, ApprovalDelegation };
};
