'use strict';
const helpers = require('./_helpers');

module.exports = (sequelize, DataTypes) => {
  const h = helpers(DataTypes);

  const InventoryItem = sequelize.define(
    'InventoryItem',
    {
      ...h.pk(),
      code: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      nameAr: h.reqStr(200),
      nameEn: h.str(200),
      category: h.str(100),
      unit: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'unit' },
      quantity: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      reorderLevel: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
      unitCost: h.money(true),
      warehouse: h.str(150),
      officeId: h.fk(),
      isActive: h.bool(true),
      createdById: h.fk(),
    },
    { tableName: 'InventoryItems', paranoid: true }
  );

  const StockMovement = sequelize.define(
    'StockMovement',
    {
      ...h.pk(),
      itemId: h.fk(false),
      type: h.en('stockMovementType', 'in'),
      quantity: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      balanceAfter: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
      date: h.date(false),
      reference: h.str(60),
      purchaseOrderId: h.fk(),
      projectId: h.fk(),
      officeId: h.fk(),
      recipient: h.str(200),
      notes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'StockMovements', indexes: [{ fields: ['itemId'] }] }
  );

  const Asset = sequelize.define(
    'Asset',
    {
      ...h.pk(),
      assetNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      name: h.reqStr(200),
      category: h.str(100),
      serialNumber: h.str(100),
      brand: h.str(100),
      model: h.str(100),
      purchaseDate: h.date(),
      purchaseCost: h.money(true),
      currency: h.currency(),
      supplierId: h.fk(),
      projectId: h.fk(),
      donorId: h.fk(),
      officeId: h.fk(),
      location: h.str(200),
      custodianId: h.fk(),
      condition: h.en('assetCondition', 'good'),
      status: h.en('assetStatus', 'in_use'),
      warrantyExpiry: h.date(),
      lastMaintenanceDate: h.date(),
      nextMaintenanceDate: h.date(),
      maintenanceNotes: h.text(),
      createdById: h.fk(),
    },
    { tableName: 'Assets', paranoid: true }
  );

  InventoryItem.associate = (m) => {
    InventoryItem.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    InventoryItem.hasMany(m.StockMovement, { foreignKey: 'itemId', as: 'movements' });
  };
  StockMovement.associate = (m) => {
    StockMovement.belongsTo(m.InventoryItem, { foreignKey: 'itemId', as: 'item', onDelete: 'CASCADE' });
    StockMovement.belongsTo(m.PurchaseOrder, { foreignKey: 'purchaseOrderId', as: 'purchaseOrder' });
    StockMovement.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    StockMovement.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    StockMovement.belongsTo(m.User, { foreignKey: 'createdById', as: 'createdBy' });
  };
  Asset.associate = (m) => {
    Asset.belongsTo(m.Supplier, { foreignKey: 'supplierId', as: 'supplier' });
    Asset.belongsTo(m.Project, { foreignKey: 'projectId', as: 'project' });
    Asset.belongsTo(m.Donor, { foreignKey: 'donorId', as: 'donor' });
    Asset.belongsTo(m.Office, { foreignKey: 'officeId', as: 'office' });
    Asset.belongsTo(m.Employee, { foreignKey: 'custodianId', as: 'custodian' });
  };

  return { InventoryItem, StockMovement, Asset };
};
