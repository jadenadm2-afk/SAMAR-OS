'use strict';
const express = require('express');
const { z } = require('zod');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { dateRange, DATE_RE } = require('../validators/autoSchema');
const { PROJ, ORG } = require('./_refs');

const router = express.Router();

router.use(
  '/donors',
  createResourceRouter({
    name: 'Donor',
    model: db.Donor,
    module: 'partners',
    searchFields: ['name', 'nameAr', 'country', 'contactPerson', 'email'],
    filterFields: ['type', 'status', 'country'],
    defaultOrder: [['name', 'ASC']],
  })
);

router.use(
  '/partners',
  createResourceRouter({
    name: 'Partner',
    model: db.Partner,
    module: 'partners',
    searchFields: ['name', 'nameAr', 'sector', 'contactPerson', 'email'],
    filterFields: ['type', 'status', 'governorate', 'sector'],
    defaultOrder: [['name', 'ASC']],
  })
);

const scheduleSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(200),
      dueDate: z.string().regex(DATE_RE),
      submitted: z.boolean().optional().default(false),
      submittedAt: z.string().optional().nullable(),
    })
  )
  .max(100);

/** nextReportDue = earliest unsubmitted reporting date. */
function computeNextReport(data) {
  if (!Array.isArray(data.reportingSchedule)) return data;
  const pending = data.reportingSchedule.filter((r) => !r.submitted).map((r) => r.dueDate).sort();
  data.nextReportDue = pending[0] || null;
  return data;
}

router.use(
  '/agreements',
  createResourceRouter({
    name: 'Agreement',
    model: db.Agreement,
    module: 'partners',
    searchFields: ['reference', 'title', 'obligations'],
    filterFields: ['type', 'status', 'donorId', 'partnerId', 'projectId'],
    dateField: 'endDate',
    readOnly: ['nextReportDue'],
    schemaOverrides: { reportingSchedule: scheduleSchema },
    refine: dateRange(),
    include: [ref(db.Donor, 'donor', ORG), ref(db.Partner, 'partner', ORG), ref(db.Project, 'project', PROJ)],
    defaultOrder: [['endDate', 'ASC NULLS LAST']],
    transform: (json) => {
      const today = new Date().toISOString().slice(0, 10);
      const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      return {
        ...json,
        expiringSoon: json.status === 'active' && !!json.endDate && json.endDate >= today && json.endDate <= in30,
        reportOverdue: !!json.nextReportDue && json.nextReportDue < today,
      };
    },
    hooks: {
      beforeCreate: (data) => computeNextReport(data),
      beforeUpdate: (rec, data) => computeNextReport(data),
    },
  })
);

module.exports = router;
