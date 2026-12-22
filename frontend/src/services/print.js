import { tEnum } from '../i18n';
import { fmtDate } from './format';

function getPath(obj, path) {
  return String(path)
    .split('.')
    .reduce((acc, k) => (acc === null || acc === undefined ? undefined : acc[k]), obj);
}

const escapeHtml = (s) =>
  String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Render a branded, print-ready (RTL-aware) document in a hidden iframe and open the
 * browser print dialog, where the user chooses "Save as PDF". Using the browser engine
 * guarantees correct Arabic shaping.
 * columns: [{ title, key, enum?: true, format?: (v,row)=>string }]
 */
export function printTable({ title, subtitle, columns, rows, summary = [], lang = 'ar', t }) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const head = columns.map((c) => `<th>${escapeHtml(c.title)}</th>`).join('');
  const body = rows
    .map(
      (r) =>
        `<tr>${columns
          .map((c) => {
            let v = getPath(r, c.key);
            if (c.format) v = c.format(v, r);
            else if (c.enum && t) v = tEnum(t, v);
            else if (typeof v === 'boolean') v = v ? '✓' : '✗';
            else if (Array.isArray(v)) v = v.join('، ');
            else if (v && typeof v === 'object') v = JSON.stringify(v);
            else if (typeof v === 'number') v = v.toLocaleString('en-US', { maximumFractionDigits: 2 });
            return `<td>${escapeHtml(v ?? '—')}</td>`;
          })
          .join('')}</tr>`
    )
    .join('');
  const sum = summary.length
    ? `<div class="summary">${summary
        .map((s) => `<div><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(typeof s.value === 'number' ? s.value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : s.value)}</strong></div>`)
        .join('')}</div>`
    : '';
  const html = `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
body { font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; color: #1F2A22; font-size: 11px; }
header { display:flex; align-items:center; gap:12px; border-bottom: 3px solid #E3A92B; padding-bottom: 8px; margin-bottom: 10px; }
header img { height: 56px; }
header h1 { margin: 0; font-size: 18px; color: #1E5631; }
header .org { font-size: 11px; color: #4E8B3A; }
.meta { font-size: 10px; color: #666; margin-bottom: 8px; }
table { width: 100%; border-collapse: collapse; }
th { background: #E8F1E4; color: #1E5631; font-weight: 700; }
th, td { border: 1px solid #d6dfd2; padding: 4px 6px; text-align: start; vertical-align: top; }
tr:nth-child(even) td { background: #fafcf9; }
.summary { display:flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
.summary div { border: 1px solid #E3A92B; background: #FBF3DF; padding: 6px 10px; border-radius: 6px; display:flex; gap: 8px; }
footer { margin-top: 16px; font-size: 9px; color: #888; text-align: center; }
</style></head><body>
<header><img src="${window.location.origin}/logo.png" alt=""><div><h1>${escapeHtml(title)}</h1>
<div class="org">${lang === 'ar' ? 'منظمة ثمر للبيئة والتنمية' : 'SAMAR Organization for Environment & Development'} — SAMAR OS</div></div></header>
<div class="meta">${escapeHtml(subtitle || '')} ${fmtDate(new Date())} | ${rows.length}</div>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${sum}
<footer>SAMAR OS — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}</footer>
</body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => iframe.remove(), 60000);
  };
  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.onload = go;
    img.onerror = go;
  } else setTimeout(go, 300);
}
