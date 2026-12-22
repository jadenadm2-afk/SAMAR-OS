import { Select, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { statusColor } from '../services/format';
import { tEnum } from '../i18n';

export function EnumSelect({ enumKey, value, onChange, mode, placeholder, allowClear = true, style, disabled }) {
  const { t } = useTranslation();
  const { enums } = useAuth();
  const values = (enums && enums[enumKey]) || [];
  return (
    <Select
      mode={mode}
      value={value === null ? undefined : value}
      onChange={(v) => onChange && onChange(v === undefined ? null : v)}
      options={values.map((v) => ({ value: v, label: tEnum(t, v) }))}
      placeholder={placeholder || t('common.selectPlaceholder')}
      allowClear={allowClear}
      showSearch
      optionFilterProp="label"
      style={{ width: '100%', minWidth: 140, ...(style || {}) }}
      disabled={disabled}
    />
  );
}

export function StatusTag({ value }) {
  const { t } = useTranslation();
  if (value === null || value === undefined) return '—';
  return <Tag color={statusColor(value)}>{tEnum(t, value)}</Tag>;
}
