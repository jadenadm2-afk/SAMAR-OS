'use strict';
/** Auto-generated initial schema snapshot for domain: finance. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Budgets', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(30), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(200), allowNull: false },
      type: { type: Sequelize.ENUM('annual', 'project'), allowNull: false, defaultValue: "project" },
      fiscalYear: { type: Sequelize.INTEGER, allowNull: false },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      totalAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      status: { type: Sequelize.ENUM('draft', 'submitted', 'approved', 'closed'), allowNull: false, defaultValue: "draft" },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('BudgetLines', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      budgetId: { type: Sequelize.UUID, allowNull: false },
      code: { type: Sequelize.STRING(30), allowNull: false },
      category: { type: Sequelize.STRING(100), allowNull: true },
      description: { type: Sequelize.STRING(250), allowNull: false },
      plannedAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      spentAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      committedAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('BudgetLines', ['budgetId'], { name: 'budgetlines_budgetid_idx' });
    await queryInterface.createTable('Transactions', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      type: { type: Sequelize.ENUM('income', 'expense'), allowNull: false, defaultValue: "expense" },
      date: { type: Sequelize.DATEONLY, allowNull: false },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      exchangeRate: { type: Sequelize.DECIMAL(15, 6), allowNull: false, defaultValue: 1 },
      description: { type: Sequelize.STRING(500), allowNull: false },
      projectId: { type: Sequelize.UUID, allowNull: true },
      budgetLineId: { type: Sequelize.UUID, allowNull: true },
      donorId: { type: Sequelize.UUID, allowNull: true },
      supplierId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      paymentMethod: { type: Sequelize.ENUM('cash', 'bank_transfer', 'cheque', 'mobile_money'), allowNull: false, defaultValue: "bank_transfer" },
      status: { type: Sequelize.ENUM('draft', 'submitted', 'approved', 'rejected', 'void'), allowNull: false, defaultValue: "draft" },
      submittedAt: { type: Sequelize.DATE, allowNull: true },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      rejectionReason: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('Transactions', ['projectId'], { name: 'transactions_projectid_idx' });
    await queryInterface.addIndex('Transactions', ['status'], { name: 'transactions_status_idx' });
    await queryInterface.addIndex('Transactions', ['date'], { name: 'transactions_date_idx' });
    await queryInterface.createTable('Payments', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      payee: { type: Sequelize.STRING(200), allowNull: false },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      date: { type: Sequelize.DATEONLY, allowNull: false },
      method: { type: Sequelize.ENUM('cash', 'bank_transfer', 'cheque', 'mobile_money'), allowNull: false, defaultValue: "bank_transfer" },
      transactionId: { type: Sequelize.UUID, allowNull: true },
      purchaseOrderId: { type: Sequelize.UUID, allowNull: true },
      supplierId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      status: { type: Sequelize.ENUM('pending', 'approved', 'paid', 'rejected', 'cancelled'), allowNull: false, defaultValue: "pending" },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      paidAt: { type: Sequelize.DATE, allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Advances', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      employeeId: { type: Sequelize.UUID, allowNull: false },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      purpose: { type: Sequelize.STRING(500), allowNull: false },
      issueDate: { type: Sequelize.DATEONLY, allowNull: true },
      dueDate: { type: Sequelize.DATEONLY, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      status: { type: Sequelize.ENUM('requested', 'approved', 'issued', 'partially_settled', 'settled', 'rejected'), allowNull: false, defaultValue: "requested" },
      settledAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      settlementDate: { type: Sequelize.DATEONLY, allowNull: true },
      settlementNotes: { type: Sequelize.TEXT, allowNull: true },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Advances');
    await queryInterface.dropTable('Payments');
    await queryInterface.dropTable('Transactions');
    await queryInterface.dropTable('BudgetLines');
    await queryInterface.dropTable('Budgets');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Budgets_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Budgets_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Transactions_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Transactions_paymentMethod";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Transactions_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Payments_method";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Payments_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Advances_status";');
  },
};
