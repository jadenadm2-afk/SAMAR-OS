'use strict';
/** Unauthenticated endpoints: health check and the public complaint (feedback) channel. */
const express = require('express');
const { z } = require('zod');
const db = require('../models');
const enums = require('../config/enums');
const audit = require('../services/audit.service');
const psea = require('../services/psea.service');
const { notifyPermission } = require('../services/notification.service');
const { publicFormLimiter } = require('../middleware/rateLimit');
const { notFound } = require('../utils/errors');

const router = express.Router();

router.get('/health', async (req, res) => {
  try {
    await db.sequelize.authenticate();
    res.json({ status: 'ok', db: 'ok', time: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'degraded', db: 'unreachable' });
  }
});

router.get('/public/meta', (req, res) => {
  res.json({
    data: {
      complaintCategory: enums.complaintCategory,
      governorate: enums.governorate,
      gender: enums.gender,
      ageGroup: enums.ageGroup,
    },
  });
});

const publicComplaintSchema = z.object({
  category: z.enum(enums.complaintCategory),
  description: z.string().trim().min(10).max(10000),
  governorate: z.string().trim().max(60).optional().nullable(),
  isAnonymous: z.boolean().default(true),
  name: z.string().trim().max(200).optional().nullable(),
  contact: z.string().trim().max(200).optional().nullable(),
  gender: z.enum(enums.gender).optional().nullable(),
  ageGroup: z.enum(enums.ageGroup).optional().default('unknown'),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

router.post('/public/complaints', publicFormLimiter, async (req, res) => {
  const body = publicComplaintSchema.parse(req.body);
  const data = psea.encryptComplaintInput({
    referenceCode: psea.complaintReference(),
    channel: 'online_form',
    category: body.category,
    sensitivity: ['sea', 'abuse'].includes(body.category) ? 'sensitive' : 'non_sensitive',
    receivedAt: new Date(),
    isAnonymous: body.isAnonymous,
    complainantName: body.isAnonymous ? null : body.name,
    complainantContact: body.isAnonymous ? null : body.contact,
    complainantGender: body.gender || null,
    complainantAgeGroup: body.ageGroup || 'unknown',
    governorate: body.governorate || null,
    description: body.description,
  });
  const complaint = await db.Complaint.create(data);
  await audit.log(null, 'complaint.public_submit', 'Complaint', complaint.id, null, { sensitive: true });
  await notifyPermission('psea:view', {
    type: 'psea.new_complaint',
    titleAr: 'بلاغ جديد عبر النموذج الإلكتروني',
    titleEn: 'New complaint received via online form',
    link: '/psea/complaints',
    entity: 'Complaint',
    entityId: complaint.id,
  });
  res.status(201).json({ data: { referenceCode: complaint.referenceCode } });
});

const PUBLIC_STATUS = { received: 'received', under_review: 'in_progress', referred_to_case: 'in_progress', closed: 'closed', rejected: 'closed' };

router.get('/public/complaints/:ref', publicFormLimiter, async (req, res) => {
  const ref = String(req.params.ref).toUpperCase().slice(0, 40);
  const complaint = await db.Complaint.findOne({ where: { referenceCode: ref }, attributes: ['referenceCode', 'status', 'receivedAt'] });
  if (!complaint) throw notFound('Reference not found');
  res.json({ data: { referenceCode: complaint.referenceCode, status: PUBLIC_STATUS[complaint.status], receivedAt: complaint.receivedAt } });
});

module.exports = router;
