import dayjs from 'dayjs';

export const fmtNumber = (v, digits = 0) =>
  v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });

export const fmtMoney = (v, currency) => (v === null || v === undefined ? '—' : `${fmtNumber(v, 2)}${currency ? ` ${currency}` : ''}`);

export const fmtDate = (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—');
export const fmtDateTime = (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—');

export const fmtCompact = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return fmtNumber(n);
};

export const fmtSize = (bytes) => {
  if (!bytes) return '—';
  if (bytes > 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
};

/** Status → tag color */
const STATUS_COLORS = {
  green: ['active', 'approved', 'completed', 'done', 'paid', 'settled', 'received', 'implemented', 'held', 'present', 'closed_ok', 'verified', 'accepted', 'in_use', 'good', 'new', 'mitigated'],
  gold: ['pending', 'submitted', 'requested', 'review', 'under_review', 'planned', 'scheduled', 'planning', 'pipeline', 'partially_received', 'partially_settled', 'investigating', 'follow_up_required', 'late', 'fair', 'medium', 'on_leave', 'internal'],
  blue: ['in_progress', 'ongoing', 'issued', 'sent', 'ordered', 'invoiced', 'open', 'action_taken', 'referred', 'referred_to_case', 'remote', 'todo', 'in_storage', 'under_maintenance', 'public'],
  red: ['rejected', 'cancelled', 'void', 'blacklisted', 'terminated', 'expired', 'delayed', 'absent', 'critical', 'urgent', 'lost', 'damaged', 'poor', 'occurred', 'declined', 'suspended', 'restricted', 'sensitive'],
  default: ['draft', 'closed', 'inactive', 'not_started', 'on_hold', 'postponed', 'disposed', 'low', 'leave', 'holiday', 'confidential'],
};
const COLOR_BY_STATUS = Object.entries(STATUS_COLORS).reduce((acc, [color, list]) => {
  list.forEach((s) => {
    acc[s] = color === 'green' ? 'success' : color === 'gold' ? 'warning' : color === 'blue' ? 'processing' : color === 'red' ? 'error' : 'default';
  });
  return acc;
}, {});
COLOR_BY_STATUS.high = 'orange';
COLOR_BY_STATUS.confidential = 'orange';

export const statusColor = (s) => COLOR_BY_STATUS[s] || 'default';
