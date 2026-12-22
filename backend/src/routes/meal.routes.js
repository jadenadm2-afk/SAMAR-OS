'use strict';
const express = require('express');
const db = require('../models');
const { createResourceRouter, ref } = require('../services/resource.service');
const { addTransition } = require('../services/workflow.service');
const { dateRange } = require('../validators/autoSchema');
const { USR, OFF, PROJ } = require('./_refs');

const router = express.Router();
const projectInclude = { model: db.Project, as: 'project', attributes: [...PROJ, 'officeId'], required: false };

/** Indicator "actual" = latest reported cumulative value (by periodEnd). */
async function recomputeIndicatorActual(indicatorId, t) {
  const latest = await db.IndicatorResult.findOne({
    where: { indicatorId },
    order: [['periodEnd', 'DESC'], ['createdAt', 'DESC']],
    transaction: t,
  });
  await db.Indicator.update({ actual: latest ? latest.value : 0 }, { where: { id: indicatorId }, transaction: t });
}

function achievement(json) {
  const range = json.target - json.baseline;
  if (!range) return json.actual >= json.target ? 100 : 0;
  return Math.max(0, Math.round(((json.actual - json.baseline) / range) * 1000) / 10);
}

router.use(
  '/indicators',
  createResourceRouter({
    name: 'Indicator',
    model: db.Indicator,
    module: 'meal',
    searchFields: ['code', 'nameAr', 'nameEn'],
    filterFields: ['projectId', 'type', 'frequency', 'responsibleId'],
    scope: { office: '$project.officeId$', own: ['responsibleId', 'createdById'] },
    scopeInclude: [projectInclude],
    readOnly: ['actual'],
    include: [projectInclude, ref(db.User, 'responsible', USR)],
    defaultOrder: [['code', 'ASC']],
    transform: (json) => ({ ...json, achievement: achievement(json) }),
  })
);

router.use(
  '/indicator-results',
  createResourceRouter({
    name: 'IndicatorResult',
    model: db.IndicatorResult,
    module: 'meal',
    filterFields: ['indicatorId', 'verified'],
    dateField: 'periodEnd',
    readOnly: ['verified'],
    include: [ref(db.Indicator, 'indicator', ['id', 'code', 'nameAr', 'nameEn', 'unit', 'target']), ref(db.User, 'reportedBy', USR)],
    defaultOrder: [['periodEnd', 'DESC']],
    refine: dateRange('periodStart', 'periodEnd'),
    hooks: {
      beforeCreate: (data, req) => ({ ...data, reportedById: data.reportedById || req.user.id }),
      afterCreate: (rec, req, t) => recomputeIndicatorActual(rec.indicatorId, t),
      afterUpdate: (rec, before, req, t) => recomputeIndicatorActual(rec.indicatorId, t),
      beforeDelete: async (rec, req, t) => {
        await rec.destroy({ transaction: t });
        await recomputeIndicatorActual(rec.indicatorId, t);
      },
    },
    extend(r, helpers) {
      addTransition(r, helpers, 'IndicatorResult', {
        action: 'verify',
        permission: 'meal:approve',
        statusField: 'verified',
        from: [false],
        sod: true,
        apply: () => ({ verified: true }),
      });
    },
  })
);

router.use(
  '/plans',
  createResourceRouter({
    name: 'MEALPlan',
    model: db.MEALPlan,
    module: 'meal',
    searchFields: ['title', 'period'],
    filterFields: ['projectId', 'status', 'responsibleId'],
    dateField: 'startDate',
    refine: dateRange(),
    include: [ref(db.Project, 'project', PROJ), ref(db.User, 'responsible', USR)],
  })
);

router.use(
  '/visits',
  createResourceRouter({
    name: 'MonitoringVisit',
    model: db.MonitoringVisit,
    module: 'meal',
    searchFields: ['location', 'purpose', 'findings'],
    filterFields: ['projectId', 'activityId', 'status', 'visitorId', 'officeId'],
    dateField: 'visitDate',
    scope: { office: 'officeId', own: ['visitorId', 'createdById'] },
    include: [
      ref(db.Project, 'project', PROJ),
      ref(db.Activity, 'activity', ['id', 'code', 'nameAr', 'nameEn']),
      ref(db.Office, 'office', OFF),
      ref(db.User, 'visitor', USR),
    ],
    defaultOrder: [['visitDate', 'DESC']],
  })
);

router.use(
  '/evaluations',
  createResourceRouter({
    name: 'Evaluation',
    model: db.Evaluation,
    module: 'meal',
    searchFields: ['title', 'evaluator', 'findings'],
    filterFields: ['projectId', 'type', 'status'],
    dateField: 'startDate',
    refine: dateRange(),
    include: [ref(db.Project, 'project', PROJ)],
  })
);

module.exports = router;
