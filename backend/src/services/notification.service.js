'use strict';
const { Op } = require('sequelize');
const db = require('../models');

/** Create notifications for specific users (deduplicated, ignores empty). */
async function notifyUsers(userIds, payload, { transaction } = {}) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return;
  await db.Notification.bulkCreate(
    ids.map((userId) => ({
      userId,
      type: payload.type,
      titleAr: payload.titleAr,
      titleEn: payload.titleEn,
      body: payload.body || null,
      link: payload.link || null,
      entity: payload.entity || null,
      entityId: payload.entityId ? String(payload.entityId) : null,
    })),
    { transaction }
  );
}

/**
 * Find active users holding a permission; optionally restricted to an office
 * (users with global "all" scope are always included).
 */
async function usersWithPermission(permissionKey, { officeId, excludeUserId, transaction } = {}) {
  const users = await db.User.findAll({
    where: { isActive: true },
    attributes: ['id', 'officeId'],
    include: [
      {
        model: db.Role,
        as: 'roles',
        attributes: ['dataScope'],
        through: { attributes: [] },
        required: true,
        include: [{ model: db.Permission, as: 'permissions', attributes: [], where: { key: permissionKey }, through: { attributes: [] }, required: true }],
      },
    ],
    transaction,
  });
  return users
    .filter((u) => u.id !== excludeUserId)
    .filter((u) => !officeId || u.officeId === officeId || u.roles.some((r) => r.dataScope === 'all'))
    .map((u) => u.id);
}

async function notifyPermission(permissionKey, payload, opts = {}) {
  const ids = await usersWithPermission(permissionKey, opts);
  await notifyUsers(ids, payload, opts);
}

/** True if a notification of this type/entity was already sent to the user since `since`. */
async function alreadyNotified(userId, type, entityId, since) {
  const count = await db.Notification.count({
    where: { userId, type, entityId: String(entityId), createdAt: { [Op.gte]: since } },
  });
  return count > 0;
}

module.exports = { notifyUsers, notifyPermission, usersWithPermission, alreadyNotified };
