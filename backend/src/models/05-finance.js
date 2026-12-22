'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Budget = sequelize.define(
    'Budget',
    {
      ...h.pk(),
      code: { type: DataTypes.STRING(30), allowNull: false, unique: true },
      name: h.reqStr(200),
      type: h.en('budgetType', 'project'),
      fiscalYear: { type: DataTypes.INTEGER, allowNull: false },
      projectId: h.fk(),
      officeId: h.fk(),
      currency: h.currency(),
      totalAmount: h.money(false),
      status: h.en('budgetStatus', 'draft'),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Budgets', paranoid: true }
  );

  const BudgetLine = sequelize.define(
    'BudgetLine',
    {
      ...h.pk(),
      budgetId: h.fk(false),
      code: h.reqStr(30),
      category: h.str(100),
      description: h.reqStr(250),
      plannedAmount: h.money(false),
      spentAmount: h.money(false),
      committedAmount: h.money(false),
      createdById: h.fk(),
    },
    { tableName: 'BudgetLines', paranoid: true, indexes: [{ fields: ['budgetId'] }] }
  );

  const Transaction = sequelize.define(
    'Transaction',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      type: h.en('transactionType', 'expense'),
      date: h.date(false),
      amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, validate: { min: 0.01 } },
      currency: h.currency(),
      exchangeRate: { type: DataTypes.DECIMAL(15, 6), allowNull: false, defaultValue: 1 },
      description: h.reqStr(500),
      projectId: h.fk(),
      budgetLineId: h.fk(),
      donorId: h.fk(),
      supplierId: h.fk(),
      officeId: h.fk(),
      paymentMethod: h.en('paymentMethod', 'bank_transfer'),
      status: h.en('transactionStatus', 'draft'),
      submittedAt: h.datetime(),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      rejectionReason: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Transactions', paranoid: true, indexes: [{ fields: ['projectId'] }, { fields: ['status'] }, { fields: ['date'] }] }
  );

  const Payment = sequelize.define(
    'Payment',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      payee: h.reqStr(200),
      amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, validate: { min: 0.01 } },
      currency: h.currency(),
      date: h.date(false),
      method: h.en('paymentMethod', 'bank_transfer'),
      transactionId: h.fk(),
      purchaseOrderId: h.fk(),
      supplierId: h.fk(),
      projectId: h.fk(),
      officeId: h.fk(),
      status: h.en('paymentStatus', 'pending'),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      paidAt: h.datetime(),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Payments', paranoid: true }
  );

  const Advance = sequelize.define(
    'Advance',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      employeeId: h.fk(false),
      amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, validate: { min: 0.01 } },
      currency: h.currency(),
      purpose: h.reqStr(500),
      issueDate: h.date(),
      dueDate: h.date(),
      projectId: h.fk(),
      officeId: h.fk(),
      status: h.en('advanceStatus', 'requested'),
      settledAmount: h.money(false),
      settlementDate: h.date(),
      settlementNotes: h.text(),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      createdById: h.fk(),
    },
    { tableName: 'Advances', paranoid: true }
  );

  Budget.associate = (m) => {
    Budget.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Budget.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Budget.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
    Budget.hasMany(m.BudgetLine, { foreignKey: 'budgetId', as: 'lines' });
  };
  BudgetLine.associate = (m) => {
    BudgetLine.belongsTo(m.Budget, { foreignKey: 'budgetId', as: 'budget', onDelete: 'CASCADE' });
  };
  Transaction.associate = (m) => {
    Transaction.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Transaction.belongsTo(m.BudgetLine, { foreignKey: 'budgetLineId', as: 'budgetLine' });
    Transaction.belongsTo(m.Donor, { foreignKey: 'donorId', as: 'donor' });
    Transaction.belongsTo(m.Supplier, { foreignKey: 'supplierId', as: 'supplier' });
    Transaction.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Transaction.belongsTo(m.User, { foreignKey: 'createdById', as: 'createdBy' });
    Transaction.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
  };
  Payment.associate = (m) => {
    Payment.belongsTo(m.Transaction, { foreignKey: 'transactionId', as: 'transaction' });
    Payment.belongsTo(m.PurchaseOrder, { foreignKey: 'purchaseOrderId', as: 'purchaseOrder' });
    Payment.belongsTo(m.Supplier, { foreignKey: 'supplierId', as: 'supplier' });
    Payment.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Payment.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Payment.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
  };
  Advance.associate = (m) => {
    Advance.belongsTo(m.Employee, { foreignKey: 'employeeId', as: 'employee' });
    Advance.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Advance.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Advance.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
  };

  return { Budget, BudgetLine, Transaction, Payment, Advance };
};
