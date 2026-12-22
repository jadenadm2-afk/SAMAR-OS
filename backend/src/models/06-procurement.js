'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const Supplier = sequelize.define(
    'Supplier',
    {
      ...h.pk(),
      name: h.reqStr(200),
      registrationNumber: h.str(60),
      taxNumber: h.str(60),
      category: h.str(100),
      contactPerson: h.str(150),
      phone: h.str(30),
      email: h.str(150),
      address: h.str(255),
      bankDetails: h.text(),
      rating: { type: DataTypes.DECIMAL(3, 2), allowNull: true, validate: { min: 0, max: 5 } },
      evaluationNotes: h.text(),
      status: h.en('supplierStatus', 'active'),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Suppliers', paranoid: true }
  );

  const PurchaseRequest = sequelize.define(
    'PurchaseRequest',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      title: h.reqStr(250),
      requesterId: h.fk(),
      projectId: h.fk(),
      budgetLineId: h.fk(),
      officeId: h.fk(),
      neededBy: h.date(),
      items: h.json([]),
      estimatedTotal: h.money(false),
      currency: h.currency(),
      justification: h.text(),
      status: h.en('purchaseRequestStatus', 'draft'),
      submittedAt: h.datetime(),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      rejectionReason: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'PurchaseRequests', paranoid: true }
  );

  const Quotation = sequelize.define(
    'Quotation',
    {
      ...h.pk(),
      purchaseRequestId: h.fk(false),
      supplierId: h.fk(false),
      quotationNumber: h.str(60),
      date: h.date(),
      totalAmount: h.money(false),
      currency: h.currency(),
      validUntil: h.date(),
      deliveryDays: h.int(),
      isSelected: h.bool(false),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Quotations', paranoid: true }
  );

  const PurchaseOrder = sequelize.define(
    'PurchaseOrder',
    {
      ...h.pk(),
      reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      purchaseRequestId: h.fk(),
      supplierId: h.fk(false),
      quotationId: h.fk(),
      projectId: h.fk(),
      officeId: h.fk(),
      orderDate: h.date(false),
      deliveryDate: h.date(),
      items: h.json([]),
      totalAmount: h.money(false),
      currency: h.currency(),
      status: h.en('purchaseOrderStatus', 'draft'),
      approvedById: h.fk(),
      approvedAt: h.datetime(),
      receivedAt: h.datetime(),
      receivedById: h.fk(),
      receiptNotes: h.text(),
      invoiceNumber: h.str(60),
      invoiceDate: h.date(),
      invoiceAmount: h.money(true),
      createdById: h.fk(),
    },
    { tableName: 'PurchaseOrders', paranoid: true }
  );

  Supplier.associate = () => {};
  PurchaseRequest.associate = (m) => {
    PurchaseRequest.belongsTo(m.User, { foreignKey: 'requesterId', as: 'requester' });
    PurchaseRequest.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    PurchaseRequest.belongsTo(m.BudgetLine, { foreignKey: 'budgetLineId', as: 'budgetLine' });
    PurchaseRequest.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    PurchaseRequest.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
    PurchaseRequest.hasMany(m.Quotation, { foreignKey: 'purchaseRequestId', as: 'quotations' });
  };
  Quotation.associate = (m) => {
    Quotation.belongsTo(m.PurchaseRequest, { foreignKey: 'purchaseRequestId', as: 'purchaseRequest', onDelete: 'CASCADE' });
    Quotation.belongsTo(m.Supplier, { foreignKey: 'supplierId', as: 'supplier' });
  };
  PurchaseOrder.associate = (m) => {
    PurchaseOrder.belongsTo(m.PurchaseRequest, { foreignKey: 'purchaseRequestId', as: 'purchaseRequest' });
    PurchaseOrder.belongsTo(m.Supplier, { foreignKey: 'supplierId', as: 'supplier' });
    PurchaseOrder.belongsTo(m.Quotation, { foreignKey: 'quotationId', as: 'quotation' });
    PurchaseOrder.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    PurchaseOrder.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    PurchaseOrder.belongsTo(m.User, { foreignKey: 'approvedById', as: 'approvedBy' });
    PurchaseOrder.belongsTo(m.User, { foreignKey: 'receivedById', as: 'receivedBy' });
  };

  return { Supplier, PurchaseRequest, Quotation, PurchaseOrder };
};
