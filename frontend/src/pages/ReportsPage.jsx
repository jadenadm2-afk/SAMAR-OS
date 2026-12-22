import { useState } from 'react';
import { App, Button, Card, Col, DatePicker, Row, Select, Space, Statistic, Table } from 'antd';
import { FileExcelOutlined, FilePdfOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { downloadFile, errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { tEnum } from '../i18n';
import { printTable } from '../services/print';

const getPath = (obj, path) => String(path).split('.').reduce((a, k) => (a == null ? undefined : a[k]), obj);

export default function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { can, enums } = useAuth();
  const lang = i18n.language;

  const { data: list } = useQuery({ queryKey: ['/reports'], queryFn: async () => (await api.get('/reports')).data.data });
  const [selected, setSelected] = useState(null);
  const [range, setRange] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const filters = () => {
    const f = {};
    if (range && range[0]) f.dateFrom = range[0].format('YYYY-MM-DD');
    if (range && range[1]) f.dateTo = range[1].format('YYYY-MM-DD');
    return f;
  };

  const run = async (key = selected) => {
    if (!key) return;
    setLoading(true);
    try {
      const res = await api.get(`/reports/${key}`, { params: filters() });
      setReport(res.data.data);
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const exportExcel = async () => {
    const enumLabels = {};
    Object.entries(enums || {}).forEach(([k, vals]) => {
      enumLabels[k] = Object.fromEntries(vals.map((v) => [v, tEnum(t, v)]));
    });
    try {
      await downloadFile(`/reports/${selected}/export`, { method: 'post', data: { filters: filters(), lang, enumLabels } });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const exportPdf = async () => {
    if (!report) return;
    try {
      await api.post(`/reports/${selected}/export-data`, { filters: filters() });
      const title = lang === 'en' ? report.titleEn : report.titleAr;
      const rows = report.localizedKey
        ? report.rows.map((r) => ({ ...r, [report.localizedKey]: r[`${report.localizedKey}${lang === 'en' ? 'En' : 'Ar'}`] }))
        : report.rows;
      printTable({
        title,
        lang,
        t,
        rows,
        columns: report.columns.map((c) => ({ key: c.key, title: lang === 'en' ? c.en : c.ar, enum: !!c.enum })),
        summary: (report.summary || []).map((s) => ({ label: lang === 'en' ? s.en : s.ar, value: s.value })),
      });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const columns = report
    ? report.columns.map((c) => ({
        title: lang === 'en' ? c.en : c.ar,
        key: c.key,
        render: (_, r) => {
          const k = report.localizedKey === c.key ? `${c.key}${lang === 'en' ? 'En' : 'Ar'}` : c.key;
          const v = getPath(r, k);
          if (c.enum) return tEnum(t, v);
          if (typeof v === 'number') return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
          return v ?? '—';
        },
      }))
    : [];

  return (
    <>
      <PageHeader title={t('pages.reportsTitle')} />
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Select
            style={{ minWidth: 320 }}
            placeholder={t('pages.selectReport')}
            value={selected}
            onChange={(v) => { setSelected(v); run(v); }}
            options={(list || []).map((r) => ({ value: r.key, label: lang === 'en' ? r.titleEn : r.titleAr }))}
          />
          <DatePicker.RangePicker value={range} onChange={setRange} placeholder={[t('common.dateFrom'), t('common.dateTo')]} />
          <Button type="primary" icon={<PlayCircleOutlined />} disabled={!selected} loading={loading} onClick={() => run()}>
            {t('common.generate')}
          </Button>
          {report && can('reports:export') && (
            <>
              <Button icon={<FileExcelOutlined />} onClick={exportExcel}>{t('common.exportExcel')}</Button>
              <Button icon={<FilePdfOutlined />} onClick={exportPdf}>{t('common.exportPdf')}</Button>
            </>
          )}
        </Space>
      </Card>

      {report && (
        <>
          {report.summary && report.summary.length > 0 && (
            <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
              {report.summary.map((s, i) => (
                <Col key={i} xs={12} md={6}>
                  <Card size="small" className="stat-card">
                    <Statistic title={lang === 'en' ? s.en : s.ar} value={typeof s.value === 'number' ? s.value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : s.value} />
                  </Card>
                </Col>
              ))}
            </Row>
          )}
          <Card title={lang === 'en' ? report.titleEn : report.titleAr}>
            <Table rowKey={(r, i) => r.id || i} size="small" loading={loading} columns={columns} dataSource={report.rows} scroll={{ x: 'max-content' }} pagination={{ pageSize: 25 }} />
          </Card>
        </>
      )}
    </>
  );
}
