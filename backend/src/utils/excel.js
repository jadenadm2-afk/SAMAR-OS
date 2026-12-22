'use strict';
const ExcelJS = require('exceljs');

/** Resolve dotted paths like "project.nameAr" */
function getPath(obj, path) {
  return String(path)
    .split('.')
    .reduce((acc, k) => (acc === null || acc === undefined ? undefined : acc[k]), obj);
}

function formatValue(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? '✓' : '✗';
  return v;
}

/**
 * Build a branded Excel workbook.
 * columns: [{ key: 'project.nameAr', title: 'المشروع', map?: {value: label} }]
 */
async function buildWorkbook({ sheetName = 'Report', title, columns, rows, rtl = true, summary }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SAMAR OS';
  wb.created = new Date();
  const ws = wb.addWorksheet(String(sheetName).slice(0, 31), { views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 3 }] });

  ws.mergeCells(1, 1, 1, Math.max(columns.length, 1));
  const titleCell = ws.getCell(1, 1);
  titleCell.value = `${title || sheetName} — SAMAR OS`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5631' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, Math.max(columns.length, 1));
  ws.getCell(2, 1).value = `${new Date().toISOString().slice(0, 16).replace('T', ' ')}  |  ${rows.length}`;
  ws.getCell(2, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } };

  const header = ws.getRow(3);
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.title || c.key;
    cell.font = { bold: true, color: { argb: 'FF1E5631' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E7C4' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFE3A92B' } } };
    ws.getColumn(i + 1).width = Math.min(Math.max(String(c.title || c.key).length + 6, 14), 50);
  });

  rows.forEach((row) => {
    const values = columns.map((c) => {
      const raw = getPath(row, c.key);
      if (c.map && raw !== null && raw !== undefined && c.map[raw] !== undefined) return c.map[raw];
      return formatValue(raw);
    });
    ws.addRow(values);
  });

  if (summary && summary.length) {
    ws.addRow([]);
    summary.forEach((s) => {
      const r = ws.addRow([s.label, s.value]);
      r.font = { bold: true };
    });
  }
  return wb;
}

module.exports = { buildWorkbook, getPath };
