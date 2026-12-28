'use strict';
const db = require('../models');
const { MODULES, ACTION_LABELS, DEFAULT_ROLES, PSEA_PERMISSION_PREFIX } = require('../config/permissions');

/**
 * Upsert the permission catalogue and make sure default system roles exist.
 * - New permissions are always inserted.
 * - Default roles are created with their default permissions if missing.
 * - Existing role permission assignments are NOT changed unless resetSystemRoles=true
 *   (so administrators' customisations survive deployments).
 */
async function syncPermissions({ resetSystemRoles = false, transaction } = {}) {
  const byKey = {};
  const createdKeys = new Set();
  for (const [mod, def] of Object.entries(MODULES)) {
    for (const action of def.actions) {
      const key = `${mod}:${action}`;
      const [perm, permCreated] = await db.Permission.findOrCreate({
        where: { key },
        defaults: {
          key,
          module: mod,
          action,
          descriptionAr: `${ACTION_LABELS[action].ar} - ${def.ar}`,
          descriptionEn: `${ACTION_LABELS[action].en} - ${def.en}`,
        },
        transaction,
      });
      byKey[key] = perm;
      if (permCreated) createdKeys.add(key);
    }
  }

  for (const roleDef of DEFAULT_ROLES) {
    const [role, created] = await db.Role.findOrCreate({
      where: { key: roleDef.key },
      defaults: {
        key: roleDef.key,
        nameAr: roleDef.nameAr,
        nameEn: roleDef.nameEn,
        dataScope: roleDef.dataScope,
        clearanceLevel: roleDef.clearanceLevel,
        isSystem: true,
      },
      transaction,
    });
    if (!created && !resetSystemRoles && createdKeys.size) {
      // Newly introduced permissions are granted to the default roles that define them (existing grants untouched).
      const fresh = roleDef.permissions.filter((k) => createdKeys.has(k)).map((k) => byKey[k]);
      if (fresh.length) await role.addPermissions(fresh, { transaction });
    }
    if (created || resetSystemRoles) {
      await role.setPermissions(
        roleDef.permissions.map((k) => byKey[k]),
        { transaction }
      );
      if (resetSystemRoles) {
        await role.update({ dataScope: roleDef.dataScope, clearanceLevel: roleDef.clearanceLevel }, { transaction });
      }
    }
  }
  return byKey;
}

/** Does a set of permission keys include any PSEA permission? */
const containsPsea = (keys) => keys.some((k) => k.startsWith(PSEA_PERMISSION_PREFIX));

/** Return permission keys for given role ids. */
async function permissionKeysForRoles(roleIds) {
  if (!roleIds.length) return [];
  const roles = await db.Role.findAll({
    where: { id: roleIds },
    include: [{ model: db.Permission, as: 'permissions', attributes: ['key'], through: { attributes: [] } }],
  });
  return [...new Set(roles.flatMap((r) => r.permissions.map((p) => p.key)))];
}

module.exports = { syncPermissions, containsPsea, permissionKeysForRoles };
