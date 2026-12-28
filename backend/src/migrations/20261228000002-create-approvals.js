'use strict';
/** Central approval workflow engine (SRD §37, §40). */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(qi, Sequelize) {
    const id = { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') };
    const ts = {
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('now()') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('now()') },
    };
    const ref = (table, onDelete = 'SET NULL') => ({
      type: Sequelize.UUID, allowNull: true, references: { model: table, key: 'id' }, onDelete, onUpdate: 'CASCADE',
    });

    await qi.createTable('ApprovalWorkflows', {
      id,
      key: { type: Sequelize.STRING(60), allowNull: false, unique: true },
      nameAr: { type: Sequelize.STRING(150), allowNull: false },
      nameEn: { type: Sequelize.STRING(150), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      uniqueApprovers: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      updatedById: ref('Users'),
      ...ts,
    });

    await qi.createTable('ApprovalWorkflowSteps', {
      id,
      workflowId: { ...ref('ApprovalWorkflows', 'CASCADE'), allowNull: false },
      stepOrder: { type: Sequelize.INTEGER, allowNull: false },
      nameAr: { type: Sequelize.STRING(150), allowNull: false },
      nameEn: { type: Sequelize.STRING(150), allowNull: false },
      approverType: { type: Sequelize.STRING(20), allowNull: false }, // role | permission | user
      approverRef: { type: Sequelize.STRING(120), allowNull: false }, // role key | permission key | user id
      minAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: true },
      maxAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: true },
      requireSod: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      ...ts,
    });
    await qi.addIndex('ApprovalWorkflowSteps', ['workflowId', 'stepOrder'], { unique: true, name: 'approval_steps_order_uq' });

    await qi.createTable('ApprovalRequests', {
      id,
      referenceNumber: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      workflowId: ref('ApprovalWorkflows'),
      entityType: { type: Sequelize.STRING(60), allowNull: false },
      entityId: { type: Sequelize.STRING(64), allowNull: false },
      title: { type: Sequelize.STRING(250), allowNull: false },
      requesterId: ref('Users'),
      officeId: ref('Offices'),
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: true },
      currency: { type: Sequelize.STRING(3), allowNull: true },
      status: { type: Sequelize.STRING(20), allowNull: false, defaultValue: 'pending' },
      currentStep: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      steps: { type: Sequelize.JSONB, allowNull: false, defaultValue: [] }, // frozen copy of applicable steps
      snapshot: { type: Sequelize.JSONB, allowNull: true }, // copy of the request payload at submission/approval
      delegatedToId: ref('Users'),
      submittedAt: { type: Sequelize.DATE, allowNull: true },
      completedAt: { type: Sequelize.DATE, allowNull: true },
      ...ts,
    });
    await qi.addIndex('ApprovalRequests', ['status']);
    await qi.addIndex('ApprovalRequests', ['entityType', 'entityId']);
    await qi.addIndex('ApprovalRequests', ['requesterId']);

    await qi.createTable('ApprovalActions', {
      id,
      requestId: { ...ref('ApprovalRequests', 'CASCADE'), allowNull: false },
      stepIndex: { type: Sequelize.INTEGER, allowNull: true },
      action: { type: Sequelize.STRING(20), allowNull: false },
      actorId: ref('Users'),
      onBehalfOfId: ref('Users'),
      toUserId: ref('Users'),
      comment: { type: Sequelize.TEXT, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('now()') },
    });
    await qi.addIndex('ApprovalActions', ['requestId']);

    await qi.createTable('ApprovalDelegations', {
      id,
      fromUserId: { ...ref('Users', 'CASCADE'), allowNull: false },
      toUserId: { ...ref('Users', 'CASCADE'), allowNull: false },
      workflowId: ref('ApprovalWorkflows', 'CASCADE'), // null = all workflows
      startDate: { type: Sequelize.DATEONLY, allowNull: false },
      endDate: { type: Sequelize.DATEONLY, allowNull: false },
      reason: { type: Sequelize.STRING(255), allowNull: true },
      isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      createdById: ref('Users'),
      ...ts,
    });
  },

  async down(qi) {
    for (const t of ['ApprovalDelegations', 'ApprovalActions', 'ApprovalRequests', 'ApprovalWorkflowSteps', 'ApprovalWorkflows']) {
      await qi.dropTable(t);
    }
  },
};
