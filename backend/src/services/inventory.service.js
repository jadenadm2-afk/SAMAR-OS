'use strict';
const db = require('../models');
const audit = require('./audit.service');
const { notifyPermission } = require('./notification.service');
const { AppError, badRequest } = require('../utils/errors');

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Apply a stock movement atomically: locks the item row, validates the resulting
 * balance (no negative stock), updates the item quantity and records the movement.
 * in/out: quantity > 0. adjustment: signed delta (≠ 0), e.g. from a physical count.
 */
async function applyStockMovement(data, req, t) {
  const item = await db.InventoryItem.findByPk(data.itemId, { transaction: t, lock: t.LOCK.UPDATE });
  if (!item) throw badRequest('Inventory item not found');
  if (!item.isActive) throw badRequest('Inventory item is inactive');
  const qty = Number(data.quantity);
  if (!qty || (data.type !== 'adjustment' && qty <= 0)) throw badRequest('Quantity must be a positive number');

  const delta = data.type === 'in' ? qty : data.type === 'out' ? -qty : qty;
  const balance = round2(item.quantity + delta);
  if (balance < 0) {
    throw new AppError(409, `Insufficient stock: available ${item.quantity} ${item.unit}`, 'INSUFFICIENT_STOCK', {
      available: item.quantity,
    });
  }
  await item.update({ quantity: balance }, { transaction: t });
  const movement = await db.StockMovement.create(
    {
      ...data,
      quantity: qty,
      balanceAfter: balance,
      officeId: data.officeId || item.officeId,
      createdById: req.user.id,
    },
    { transaction: t }
  );
  await audit.log(req, 'stock.movement', 'StockMovement', movement.id, { itemId: item.id, type: data.type, quantity: qty, balanceAfter: balance }, { transaction: t });

  if (delta < 0 && balance <= item.reorderLevel) {
    await notifyPermission(
      'inventory:update',
      {
        type: 'inventory.low_stock',
        titleAr: `انخفاض مخزون الصنف: ${item.nameAr} (${balance} ${item.unit})`,
        titleEn: `Low stock: ${item.nameEn || item.nameAr} (${balance} ${item.unit})`,
        link: '/inventory/items',
        entity: 'InventoryItem',
        entityId: item.id,
      },
      { officeId: item.officeId, transaction: t }
    );
  }
  return movement;
}

module.exports = { applyStockMovement };
