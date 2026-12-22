'use strict';
const express = require('express');
const { z } = require('zod');
const audit = require('../services/audit.service');
const { REPORTS, canRun, available } = require('../services/report.service');
const { buildDashboard } = require('../services/dashboard.service');
const { requirePermission } = require('../middleware/auth');
const { buildWorkbook } = require('../utils/excel');
const { forbidden, notFound } = require('../utils/errors');

/* ---------------------------- dashboard -------------------------- */
const dashboardRouter = express.Router();
dashboardRouter.get('/', requirePermission('dashboard:view'), async (req, res) => {
  res.json({ data: await buildDashboard(req.user) });
});

/* ----------------------------- reports --------------------------- */
const reportsRouter = express.Router();

const filtersSchema = z
  .object({
    dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .passthrough();

function localize(rows, report, lang) {
  if (!report.localizedKey) return rows;
  const k = report.localizedKey;
  const suffix = lang === 'en' ? 'En' : 'Ar';
  return rows.map((r) => ({ ...r, [k]: r[`${k}${suffix}`] }));
}

async function run(req, key, filters) {
  const report = REPORTS[key];
  if (!report) throw notFound('Unknown report');
  if (!canRun(req.user, report)) throw forbidden();
  const result = await report.build(req.user, filtersSchema.parse(filters || {}));
  return { report, result };
}

reportsRouter.get('/', requirePermission('reports:view'), (req, res) => {
  res.json({ data: available(req.user) });
});

reportsRouter.get('/:key', requirePermission('reports:view'), async (req, res) => {
  const { report, result } = await run(req, req.params.key, req.query);
  res.json({
    data: {
      key: req.params.key,
      titleAr: report.titleAr,
      titleEn: report.titleEn,
      columns: report.columns,
      localizedKey: report.localizedKey || null,
      rows: result.rows,
      summary: result.summary || [],
      chart: result.chart || null,
      generatedAt: new Date().toISOString(),
    },
  });
});

/**
 * Excel export. Body: { filters, lang: 'ar'|'en', enumLabels: { enumKey: { value: label } } }
 * enumLabels lets the client supply translated labels for enum columns.
 */
reportsRouter.post('/:key/export', requirePermission('reports:export'), async (req, res) => {
  const body = z
    .object({
      filters: z.record(z.any()).optional(),
      lang: z.enum(['ar', 'en']).default('ar'),
      enumLabels: z.record(z.record(z.string())).optional().default({}),
    })
    .parse(req.body || {});
  const { report, result } = await run(req, req.params.key, body.filters);
  const ar = body.lang === 'ar';
  await audit.log(req, 'report.export', 'Report', req.params.key, { filters: body.filters, rows: result.rows.length });
  const wb = await buildWorkbook({
    sheetName: req.params.key,
    title: ar ? report.titleAr : report.titleEn,
    rtl: ar,
    rows: localize(result.rows, report, body.lang),
    columns: report.columns.map((c) => ({ key: c.key, title: ar ? c.ar : c.en, map: c.enum ? body.enumLabels[c.enum] : undefined })),
    summary: (result.summary || []).map((s) => ({ label: ar ? s.ar : s.en, value: s.value })),
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.key}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// PDF export is rendered client-side from this audited endpoint (browser print engine
// gives correct Arabic shaping/RTL). Requires the export permission.
reportsRouter.post('/:key/export-data', requirePermission('reports:export'), async (req, res) => {
  const { report, result } = await run(req, req.params.key, (req.body || {}).filters);
  await audit.log(req, 'report.export_pdf', 'Report', req.params.key, { rows: result.rows.length });
  res.json({ data: { titleAr: report.titleAr, titleEn: report.titleEn, columns: report.columns, rows: result.rows, summary: result.summary || [] } });
});

module.exports = { dashboardRouter, reportsRouter };
