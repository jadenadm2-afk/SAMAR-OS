'use strict';
/** Auto-generated initial schema snapshot for domain: inventory. Do not edit after deployment. */
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('InventoryItems', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      code: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      nameAr: { type: Sequelize.STRING(200), allowNull: false },
      nameEn: { type: Sequelize.STRING(200), allowNull: true },
      category: { type: Sequelize.STRING(100), allowNull: true },
      unit: { type: Sequelize.STRING(30), allowNull: false, defaultValue: "unit" },
      quantity: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      reorderLevel: { type: Sequelize.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      unitCost: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      warehouse: { type: Sequelize.STRING(150), allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      isActive: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.createTable('StockMovements', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      itemId: { type: Sequelize.UUID, allowNull: false },
      type: { type: Sequelize.ENUM('in', 'out', 'adjustment'), allowNull: false, defaultValue: "in" },
      quantity: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      balanceAfter: { type: Sequelize.DECIMAL(15, 2), allowNull: false },
      date: { type: Sequelize.DATEONLY, allowNull: false },
      reference: { type: Sequelize.STRING(60), allowNull: true },
      purchaseOrderId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      recipient: { type: Sequelize.STRING(200), allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
    });
    await queryInterface.addIndex('StockMovements', ['itemId'], { name: 'stockmovements_itemid_idx' });
    await queryInterface.createTable('Assets', {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.literal('gen_random_uuid()') },
      assetNumber: { type: Sequelize.STRING(40), allowNull: false, unique: true },
      name: { type: Sequelize.STRING(200), allowNull: false },
      category: { type: Sequelize.STRING(100), allowNull: true },
      serialNumber: { type: Sequelize.STRING(100), allowNull: true },
      brand: { type: Sequelize.STRING(100), allowNull: true },
      model: { type: Sequelize.STRING(100), allowNull: true },
      purchaseDate: { type: Sequelize.DATEONLY, allowNull: true },
      purchaseCost: { type: Sequelize.DECIMAL(15, 2), allowNull: true, defaultValue: null },
      currency: { type: Sequelize.STRING(3), allowNull: false, defaultValue: "USD" },
      supplierId: { type: Sequelize.UUID, allowNull: true },
      projectId: { type: Sequelize.UUID, allowNull: true },
      donorId: { type: Sequelize.UUID, allowNull: true },
      officeId: { type: Sequelize.UUID, allowNull: true },
      location: { type: Sequelize.STRING(200), allowNull: true },
      custodianId: { type: Sequelize.UUID, allowNull: true },
      condition: { type: Sequelize.ENUM('new', 'good', 'fair', 'poor', 'damaged'), allowNull: false, defaultValue: "good" },
      status: { type: Sequelize.ENUM('in_use', 'in_storage', 'under_maintenance', 'lost', 'disposed'), allowNull: false, defaultValue: "in_use" },
      warrantyExpiry: { type: Sequelize.DATEONLY, allowNull: true },
      lastMaintenanceDate: { type: Sequelize.DATEONLY, allowNull: true },
      nextMaintenanceDate: { type: Sequelize.DATEONLY, allowNull: true },
      maintenanceNotes: { type: Sequelize.TEXT, allowNull: true },
      createdById: { type: Sequelize.UUID, allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Assets');
    await queryInterface.dropTable('StockMovements');
    await queryInterface.dropTable('InventoryItems');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_StockMovements_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Assets_condition";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_Assets_status";');
  },
};
