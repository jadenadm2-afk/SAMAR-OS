'use strict';
const express = require('express');
const db = require('../models');
const { Op } = require('sequelize');
const { createResourceRouter, ref, scopeWhere } = require('../services/resource.service');
const { notFound } = require('../utils/errors');
const { applyStockMovement } = require('../services/inventory.service');
const { requirePermission } = require('../middleware/auth');
const { USR, OFF, PROJ, ORG, EMP } = require('./_refs');

const router = express.Router();
const ITEM_SCOPE = { office: 'officeId', own: ['createdById'] };

router.use(
  '/items',
  createResourceRouter({
    name: 'InventoryItem',
    model: db.InventoryItem,
    module: 'inventory',
    searchFields: ['code', 'nameAr', 'nameEn', 'category', 'warehouse'],
    filterFields: ['category', 'officeId', 'isActive', 'warehouse'],
    scope: ITEM_SCOPE,
    readOnly: ['quantity'],
    include: [ref(db.Office, 'office', OFF)],
    defaultOrder: [['code', 'ASC']],
    listWhere: (req) =>
      req.query.lowStock === 'true' ? { quantity: { [Op.lte]: db.sequelize.col('InventoryItem.reorderLevel') } } : {},
    transform: (json) => ({
      ...json,
      isLowStock: json.quantity <= json.reorderLevel,
      stockValue: json.unitCost ? Math.round(json.quantity * json.unitCost * 100) / 100 : null,
    }),
  })
);

router.use(
  '/movements',
  createResourceRouter({
    name: 'StockMovement',
    model: db.StockMovement,
    module: 'inventory',
    searchFields: ['reference', 'recipient', 'notes'],
    filterFields: ['itemId', 'type', 'projectId', 'officeId', 'purchaseOrderId'],
    dateField: 'date',
    scope: { office: 'officeId', own: ['createdById'] },
    readOnly: ['balanceAfter'],
    disable: ['create', 'update', 'delete'], // movements are immutable; created via POST below
    include: [
      ref(db.InventoryItem, 'item', ['id', 'code', 'nameAr', 'nameEn', 'unit']),
      ref(db.Project, 'project', PROJ),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'createdBy', USR),
    ],
    defaultOrder: [['date', 'DESC'], ['createdAt', 'DESC']],
    extend(r, helpers) {
      r.post('/', requirePermission('inventory:create'), async (req, res) => {
        const data = helpers.schemas.create.parse(req.body);
        const visible = await db.InventoryItem.findOne({
          where: { [Op.and]: [{ id: data.itemId }, scopeWhere(req.user, ITEM_SCOPE)] },
          attributes: ['id'],
        });
        if (!visible) throw notFound('Inventory item not found');
        const movement = await db.sequelize.transaction((t) => applyStockMovement(data, req, t));
        const fresh = await helpers.findScoped(req, movement.id).catch(() => movement);
        res.status(201).json({ data: helpers.sanitize(fresh, req.user) });
      });
    },
  })
);

router.use(
  '/assets',
  createResourceRouter({
    name: 'Asset',
    model: db.Asset,
    module: 'inventory',
    searchFields: ['assetNumber', 'name', 'serialNumber', 'brand', 'model', 'location'],
    filterFields: ['category', 'status', 'condition', 'officeId', 'projectId', 'donorId', 'custodianId', 'supplierId'],
    dateField: 'purchaseDate',
    scope: { office: 'officeId', own: ['createdById'] },
    include: [
      ref(db.Supplier, 'supplier', ['id', 'name']),
      ref(db.Project, 'project', PROJ),
      ref(db.Donor, 'donor', ORG),
      ref(db.Office, 'office', OFF),
      ref(db.Employee, 'custodian', EMP),
    ],
    defaultOrder: [['assetNumber', 'ASC']],
    transform: (json) => ({
      ...json,
      maintenanceDue: !!json.nextMaintenanceDate && json.nextMaintenanceDate <= new Date().toISOString().slice(0, 10),
    }),
  })
);

module.exports = router;
