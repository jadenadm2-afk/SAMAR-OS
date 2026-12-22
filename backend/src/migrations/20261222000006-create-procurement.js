'use strict';
/** Auto-generated initial schema snapshot for domain: procurement. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Suppliers', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      name: { type: Sequelize.STRING(200), allowNull: false },
      registrationNumber: { type: Sequelize.STRING(60), allowNull: true },
      taxNumber: { type: Sequelize.STRING(60), allowNull: true },
      category: { type: Sequelize.STRING(100), allowNull: true },
      contactPerson: { type: Sequelize.STRING(150), allowNull: true },
      phone: { type: Sequelize.STRING(30), allowNull: true },
      email: { type: Sequelize.STRING(150), allowNull: true },
      address: { type: Sequelize.STRING(255), allowNull: true },
      bankDetails: { type: Sequelize.TEXT, allowNull: true },
      rating: { type: Sequelize.DECIMAL(3, 2), allowNull: true },
      evaluationNotes: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('active', 'inactive', 'blacklisted'), allowNull: false, defaultValue: "active" },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('PurchaseRequests', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      title: { type: Sequelize.STRING(250), allowNull: false },
      requesterId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      budgetLineId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      neededBy: { type: Sequelize.DATEONLY, allowNull: true },
      items: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      estimatedTotal: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      justification: { type: Sequelize.TEXT, allowNull: true },
      status: { type: Sequelize.ENUM('draft', 'submitted', 'approved', 'rejected', 'ordered', 'cancelled'), allowNull: false, defaultValue: "draft" },
      submittedAt: { type: Sequelize.DATE, allowNull: true },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      rejectionReason: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('Quotations', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      purchaseRequestId: { type: Sequelize.UUID, allowNull: false },
      supplierId: { type: Sequelize.UUID, allowNull: false },
      quotationNumber: { type: Sequelize.STRING(60), allowNull: true },
      date: { type: Sequelize.DATEONLY, allowNull: true },
      totalAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      validUntil: { type: Sequelize.DATEONLY, allowNull: true },
      deliveryDays: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
      isSelected: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('PurchaseOrders', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      reference: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      purchaseRequestId: { type: Sequelize.UUID, allowNull: true },
      supplierId: { type: Sequelize.UUID, allowNull: false },
      quotationId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      orderDate: { type: Sequelize.DATEONLY, allowNull: false },
      deliveryDate: { type: Sequelize.DATEONLY, allowNull: true },
      items: { type: Sequelize.JSONB, allowNull: true, defaultValue: [] },
      totalAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      status: { type: Sequelize.ENUM('draft', 'approved', 'sent', 'partially_received', 'received', 'invoiced', 'closed', 'cancelled'), allowNull: false, defaultValue: "draft" },
      approvedById: { type: Sequelize.UUID, allowNull: true },
      approvedAt: { type: Sequelize.DATE, allowNull: true },
      receivedAt: { type: Sequelize.DATE, allowNull: true },
      receivedById: { type: Sequelize.UUID, allowNull: true },
      receiptNotes: { type: Sequelize.TEXT, allowNull: true },
      invoiceNumber: { type: Sequelize.STRING(60), allowNull: true },
      invoiceDate: { type: Sequelize.DATEONLY, allowNull: true },
      invoiceAmount: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('PurchaseOrders');
    await queryInterface.dropTable('Quotations');
    await queryInterface.dropTable('PurchaseRequests');
    await queryInterface.dropTable('Suppliers');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Suppliers_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_PurchaseRequests_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_PurchaseOrders_status";');
  },
};
