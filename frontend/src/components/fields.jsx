import dayjs from 'dayjs';
import { Checkbox, DatePicker, Input, InputNumber, Progress, Select, Space, Switch, Tag, Tooltip } from 'antd';
import { CheckCircleTwoTone, CloseCircleOutlined } from '@ant-design/icons';
import LookupSelect from './LookupSelect';
import { EnumSelect, StatusTag } from './EnumSelect';
import { ItemsEditor, ScheduleEditor } from './ListEditors';
import { displayName, tEnum } from '../i18n';
import { fmtDate, fmtDateTime, fmtMoney, fmtNumber } from '../services/format';

/** Association alias for a lookup field: programId -> program */
export const aliasOf = (field) => field.ref || field.name.replace(/Id$/, '');

/** Label path used for Excel export of lookup columns. */
const REF_LABEL = {
  users: 'fullName',
  donors: 'name',
  partners: 'name',
  suppliers: 'name',
  employees: 'fullNameAr',
  'budget-lines': 'description',
  'purchase-requests': 'reference',
  'purchase-orders': 'reference',
  meetings: 'title',
  complaints: 'referenceCode',
  cases: 'caseNumber',
  budgets: 'name',
};

export function exportKey(field, lang) {
  if (field.type === 'lookup') {
    const label = REF_LABEL[field.lookup];
    if (label === 'fullNameAr') return `${aliasOf(field)}.${lang === 'en' ? 'fullNameEn' : 'fullNameAr'}`;
    return `${aliasOf(field)}.${label || (lang === 'en' ? 'nameEn' : 'nameAr')}`;
  }
  return field.name;
}

/** Render a field value for tables/descriptions. */
export function renderValue(field, record, t, lang) {
  const v = record[field.name];
  if (field.render) return field.render(v, record, t, lang);
  switch (field.type) {
    case 'enum':
      return field.tag === false ? tEnum(t, v) : <StatusTag value={v} />;
    case 'enumMulti':
      return Array.isArray(v) && v.length ? v.map((x) => <Tag key={x}>{tEnum(t, x)}</Tag>) : '—';
    case 'lookup':
      return displayName(record[aliasOf(field)], lang);
    case 'lookupMulti':
      return Array.isArray(v) ? `${v.length}` : '—';
    case 'date':
      return fmtDate(v);
    case 'datetime':
      return fmtDateTime(v);
    case 'money':
      return fmtMoney(v, record[field.currencyField || 'currency']);
    case 'number':
      return fmtNumber(v, field.digits || 0);
    case 'percent':
      return v === null || v === undefined ? '—' : <Progress percent={Math.round(v)} size="small" style={{ minWidth: 90, margin: 0 }} />;
    case 'boolean':
      return v ? <CheckCircleTwoTone twoToneColor="#4E8B3A" /> : <CloseCircleOutlined style={{ color: '#bbb' }} />;
    case 'tags':
      return Array.isArray(v) && v.length ? v.map((x) => <Tag key={x}>{x}</Tag>) : '—';
    case 'textarea':
      return v ? (
        <Tooltip title={v}>
          <span style={{ whiteSpace: 'pre-wrap' }}>{String(v).length > 300 ? `${String(v).slice(0, 300)}…` : v}</span>
        </Tooltip>
      ) : (
        '—'
      );
    case 'items':
      return Array.isArray(v) ? `${v.length}` : '—';
    case 'schedule':
      return Array.isArray(v) && v.length
        ? v.map((r, i) => (
            <div key={i}>
              {r.submitted ? '✅' : '⏳'} {r.title} — {r.dueDate}
            </div>
          ))
        : '—';
    default:
      return v === null || v === undefined || v === '' ? '—' : String(v);
  }
}

/** Form input element for a field. */
export function FieldInput({ field, form, disabled, ...rest }) {
  const common = { ...rest, disabled: disabled || field.disabled, placeholder: field.placeholder };
  switch (field.type) {
    case 'textarea':
      return <Input.TextArea rows={field.rows || 3} {...common} maxLength={field.maxLength} />;
    case 'number':
      return <InputNumber style={{ width: '100%' }} min={field.min} max={field.max} step={field.step} {...common} />;
    case 'money':
      return <InputNumber style={{ width: '100%' }} min={0} step={0.01} {...common} formatter={(v) => (v === undefined || v === null ? '' : `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ','))} parser={(v) => (v ? v.replace(/,/g, '') : v)} />;
    case 'percent':
      return <InputNumber style={{ width: '100%' }} min={0} max={100} addonAfter="%" {...common} />;
    case 'date':
      return <DatePicker style={{ width: '100%' }} {...common} />;
    case 'datetime':
      return <DatePicker showTime={{ format: 'HH:mm' }} format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} {...common} />;
    case 'boolean':
      return field.checkbox ? <Checkbox {...common} /> : <Switch {...common} />;
    case 'enum':
      return <EnumSelect enumKey={field.enum} {...common} />;
    case 'enumMulti':
      return <EnumSelect enumKey={field.enum} mode="multiple" {...common} />;
    case 'lookup':
      return <LookupSelect resource={field.lookup} params={typeof field.params === 'function' ? field.params(form) : field.params} {...common} />;
    case 'lookupMulti':
      return <LookupSelect resource={field.lookup} mode="multiple" {...common} />;
    case 'tags':
      return <Select mode="tags" style={{ width: '100%' }} tokenSeparators={[',', '،']} {...common} />;
    case 'items':
      return <ItemsEditor name={field.name} required={field.required} />;
    case 'schedule':
      return <ScheduleEditor name={field.name} required={field.required} />;
    case 'password':
      return <Input.Password autoComplete="new-password" {...common} />;
    case 'email':
      return <Input type="email" dir="ltr" {...common} />;
    default:
      return <Input {...common} maxLength={field.maxLength} dir={field.ltr ? 'ltr' : undefined} />;
  }
}

/** API record -> form values */
export function toFormValues(fields, record) {
  const values = {};
  fields.forEach((f) => {
    let v = record ? record[f.name] : undefined;
    if (v === undefined && !record && f.default !== undefined) v = typeof f.default === 'function' ? f.default() : f.default;
    if ((f.type === 'date' || f.type === 'datetime') && v) v = dayjs(v);
    if (f.type === 'schedule' && Array.isArray(v)) v = v.map((r) => ({ ...r, dueDate: r.dueDate ? dayjs(r.dueDate) : null }));
    values[f.name] = v === null ? undefined : v;
  });
  return values;
}

/** Form values -> API payload */
export function fromFormValues(fields, values, isEdit) {
  const out = {};
  fields.forEach((f) => {
    if (!(f.name in values)) return;
    let v = values[f.name];
    if (v === undefined) v = isEdit ? null : undefined;
    if (v && f.type === 'date') v = dayjs(v).format('YYYY-MM-DD');
    if (v && f.type === 'datetime') v = dayjs(v).toISOString();
    if (f.type === 'schedule' && Array.isArray(v)) v = v.map((r) => ({ ...r, dueDate: r.dueDate ? dayjs(r.dueDate).format('YYYY-MM-DD') : null }));
    if (f.type === 'boolean' && v === null) v = false;
    if (v !== undefined) out[f.name] = v;
  });
  return out;
}

export function FilterSpace({ children }) {
  return <Space wrap>{children}</Space>;
}
