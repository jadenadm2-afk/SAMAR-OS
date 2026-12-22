'use strict';
const db = require('../models');

const SENSITIVE_KEYS = ['passwordHash', 'password', 'tokenHash', 'bankAccount', 'basicSalary', 'allowances'];

function clean(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (k.endsWith('Enc')) out[k] = '[encrypted]';
    else if (SENSITIVE_KEYS.includes(k)) out[k] = '[redacted]';
    else out[k] = v;
  });
  return out;
}

/** Compute a shallow before/after diff of changed fields. */
function diff(before, after) {
  const changes = {};
  const b = before || {};
  Object.keys(after || {}).forEach((k) => {
    if (['updatedAt', 'createdAt'].includes(k)) return;
    const bv = b[k] instanceof Date ? b[k].toISOString() : b[k];
    const av = after[k] instanceof Date ? after[k].toISOString() : after[k];
    if (JSON.stringify(bv) !== JSON.stringify(av)) changes[k] = { from: bv ?? null, to: av ?? null };
  });
  return maskDiff(changes);
}

function maskDiff(changes) {
  const out = {};
  Object.entries(changes).forEach(([k, v]) => {
    if (k.endsWith('Enc')) out[k] = '[encrypted changed]';
    else if (SENSITIVE_KEYS.includes(k)) out[k] = '[redacted changed]';
    else out[k] = v;
  });
  return out;
}

/**
 * Persist an audit entry. Never throws (audit failure must not break the request),
 * but logs errors to stderr.
 */
async function log(req, action, entity, entityId, changes, { sensitive = false, transaction, userId } = {}) {
  try {
    await db.AuditLog.create(
      {
        userId: userId || (req && req.user ? req.user.id : null),
        action,
        entity,
        entityId: entityId ? String(entityId) : null,
        changes: sensitive ? (changes ? { fields: Object.keys(changes) } : null) : clean(changes),
        ip: req ? req.ip : null,
        userAgent: req && req.headers ? String(req.headers['user-agent'] || '').slice(0, 300) : null,
        isSensitive: sensitive,
      },
      { transaction }
    );
  } catch (err) {
    console.error('[audit] failed to write audit log', err.message);
  }
}

module.exports = { log, diff, clean };
