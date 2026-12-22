import { useEffect, useMemo, useRef, useState } from 'react';
import { Select, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import api from '../services/api';

/**
 * Remote searchable select backed by GET /api/lookup/:resource.
 * Supports single and multiple selection, extra filter params, and preloading labels of current values.
 */
export default function LookupSelect({ resource, value, onChange, mode, params, placeholder, disabled, allowClear = true, style, onSelectOption }) {
  const { t, i18n } = useTranslation();
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  const paramsKey = JSON.stringify(params || {});

  const toOption = (o) => ({ value: o.value, label: i18n.language === 'en' ? o.labelEn || o.label : o.label, raw: o });

  const load = async (q, ids) => {
    setLoading(true);
    try {
      const res = await api.get(`/lookup/${resource}`, { params: { ...(params || {}), q: q || undefined, ids: ids || undefined, limit: 50 } });
      return res.data.data.map(toOption);
    } catch (e) {
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Initial options (+ make sure selected values have labels)
  useEffect(() => {
    let active = true;
    (async () => {
      const base = await load('');
      const selected = value ? (Array.isArray(value) ? value : [value]) : [];
      const missing = selected.filter((v) => !base.some((o) => o.value === v));
      const extra = missing.length ? await load('', missing.join(',')) : [];
      if (active) setOptions([...extra, ...base]);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource, paramsKey, i18n.language]);

  const onSearch = (q) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const found = await load(q);
      setOptions((prev) => {
        const selected = prev.filter((o) => (Array.isArray(value) ? value.includes(o.value) : o.value === value));
        const merged = [...selected, ...found.filter((f) => !selected.some((s) => s.value === f.value))];
        return merged;
      });
    }, 300);
  };

  const memoOptions = useMemo(() => options, [options]);

  return (
    <Select
      showSearch
      mode={mode}
      value={value === null ? undefined : value}
      onChange={(v, opt) => {
        onChange && onChange(v === undefined ? null : v);
        onSelectOption && onSelectOption(opt);
      }}
      onSearch={onSearch}
      filterOption={false}
      options={memoOptions}
      loading={loading}
      notFoundContent={loading ? <Spin size="small" /> : t('common.noData')}
      placeholder={placeholder || t('common.selectPlaceholder')}
      allowClear={allowClear}
      disabled={disabled}
      style={{ width: '100%', ...(style || {}) }}
      optionFilterProp="label"
    />
  );
}
