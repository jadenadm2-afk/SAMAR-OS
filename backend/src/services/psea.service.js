'use strict';
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const { encrypt, decrypt } = require('../utils/crypto');

/** Unguessable public reference code for complaints, e.g. SMR-7K3QX9MZ2A */
function complaintReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (let i = 0; i < 10; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return `SMR-${out}`;
}

/** Encrypt plaintext PSEA input fields into their *Enc columns. */
function encryptComplaintInput(data) {
  const out = { ...data };
  if ('complainantName' in out) {
    out.complainantNameEnc = out.isAnonymous ? null : encrypt(out.complainantName);
    delete out.complainantName;
  }
  if ('complainantContact' in out) {
    out.complainantContactEnc = out.isAnonymous ? null : encrypt(out.complainantContact);
    delete out.complainantContact;
  }
  if ('description' in out) {
    out.descriptionEnc = encrypt(out.description);
    delete out.description;
  }
  return out;
}

/** Decrypt complaint for output; identity only with psea:view_identity. */
function presentComplaint(json, user, raw) {
  const src = raw || json;
  const out = { ...json, description: decrypt(src.descriptionEnc) };
  if (user.can('psea:view_identity')) {
    out.complainantName = decrypt(src.complainantNameEnc);
    out.complainantContact = decrypt(src.complainantContactEnc);
  } else {
    out.identityHidden = !src.isAnonymous;
  }
  return out;
}

/**
 * Case-level restriction: PSEA staff without psea:approve (supervisor/focal point) only
 * see cases they manage or created.
 */
function caseVisibilityWhere(user) {
  if (user.can('psea:approve')) return {};
  return { [Op.or]: [{ caseManagerId: user.id }, { createdById: user.id }] };
}

function canAccessCase(record, user) {
  return user.can('psea:approve') || record.caseManagerId === user.id || record.createdById === user.id;
}

/** Small-cell suppression for anonymised statistics. */
const suppress = (rows, min = 3) =>
  rows.map((r) => ({ ...r, count: r.count < min ? null : r.count, suppressed: r.count < min }));

async function statistics({ dateFrom, dateTo } = {}) {
  const where = {};
  if (dateFrom || dateTo) {
    where.receivedAt = {};
    if (dateFrom) where.receivedAt[Op.gte] = new Date(dateFrom);
    if (dateTo) where.receivedAt[Op.lte] = new Date(`${dateTo}T23:59:59Z`);
  }
  const group = async (field) =>
    (
      await db.Complaint.findAll({
        where,
        attributes: [[field, 'key'], [db.sequelize.fn('COUNT', db.sequelize.col('id')), 'count']],
        group: [field],
        raw: true,
      })
    ).map((r) => ({ key: r.key, count: Number(r.count) }));

  const [total, byCategory, byStatus, byChannel, byGovernorate, byGender, byAgeGroup, byMonth, openCases, closedCases] =
    await Promise.all([
      db.Complaint.count({ where }),
      group('category'),
      group('status'),
      group('channel'),
      group('governorate'),
      group('complainantGender'),
      group('complainantAgeGroup'),
      db.Complaint.findAll({
        where,
        attributes: [
          [db.sequelize.fn('to_char', db.sequelize.col('receivedAt'), 'YYYY-MM'), 'key'],
          [db.sequelize.fn('COUNT', db.sequelize.col('id')), 'count'],
        ],
        group: [db.sequelize.fn('to_char', db.sequelize.col('receivedAt'), 'YYYY-MM')],
        order: [[db.sequelize.fn('to_char', db.sequelize.col('receivedAt'), 'YYYY-MM'), 'ASC']],
        raw: true,
      }).then((rows) => rows.map((r) => ({ key: r.key, count: Number(r.count) }))),
      db.Case.count({ where: { status: { [Op.ne]: 'closed' } } }),
      db.Case.count({ where: { status: 'closed' } }),
    ]);

  return {
    total,
    openCases,
    closedCases,
    byCategory,
    byStatus,
    byChannel,
    byMonth,
    // Geographic and demographic breakdowns are suppressed below 3 to prevent re-identification.
    byGovernorate: suppress(byGovernorate),
    byGender: suppress(byGender),
    byAgeGroup: suppress(byAgeGroup),
  };
}

module.exports = {
  complaintReference,
  encryptComplaintInput,
  presentComplaint,
  caseVisibilityWhere,
  canAccessCase,
  statistics,
  encrypt,
  decrypt,
};
