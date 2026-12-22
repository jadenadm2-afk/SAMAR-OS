import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, App, Button, Card, Checkbox, Form, Input, Result, Select, Space, Tabs, Typography } from 'antd';
import { GlobalOutlined, SafetyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import { tEnum } from '../i18n';
import { fmtDateTime } from '../services/format';

export default function PublicComplaintPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const rtl = i18n.language === 'ar';
  const [meta, setMeta] = useState({ complaintCategory: [], governorate: [], gender: [], ageGroup: [] });
  const [anon, setAnon] = useState(true);
  const [refCode, setRefCode] = useState(null);
  const [trackRef, setTrackRef] = useState('');
  const [tracked, setTracked] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/public/meta').then((r) => setMeta(r.data.data)).catch(() => {});
  }, []);

  const submit = async (values) => {
    setLoading(true);
    try {
      const res = await api.post('/public/complaints', { ...values, isAnonymous: anon });
      setRefCode(res.data.data.referenceCode);
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  const track = async () => {
    if (!trackRef.trim()) return;
    try {
      const res = await api.get(`/public/complaints/${encodeURIComponent(trackRef.trim())}`);
      setTracked(res.data.data);
    } catch (e) {
      setTracked(null);
      message.error(errorMessage(e, t));
    }
  };

  return (
    <div className="public-page">
      <Card className="public-card">
        <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 12 }}>
          <Link to="/login">{t('auth.login')}</Link>
          <Button type="text" icon={<GlobalOutlined />} onClick={() => i18n.changeLanguage(rtl ? 'en' : 'ar')}>
            {rtl ? 'English' : 'العربية'}
          </Button>
        </Space>
        <img src="/logo.png" alt="SAMAR" className="login-logo" />
        <Typography.Title level={3} style={{ textAlign: 'center', color: '#1E5631' }}>
          <SafetyOutlined /> {t('pages.publicComplaintTitle')}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center' }}>
          {t('pages.publicComplaintIntro')}
        </Typography.Paragraph>

        <Tabs
          items={[
            {
              key: 'submit',
              label: t('pages.publicComplaintTitle'),
              children: refCode ? (
                <Result
                  status="success"
                  title={t('pages.complaintSubmitted')}
                  subTitle={<Typography.Text copyable code style={{ fontSize: 20 }}>{refCode}</Typography.Text>}
                  extra={<Button onClick={() => setRefCode(null)}>{t('common.back')}</Button>}
                />
              ) : (
                <Form layout="vertical" onFinish={submit} initialValues={{ ageGroup: 'unknown' }}>
                  <Form.Item name="category" label={t('f.category')} rules={[{ required: true }]}>
                    <Select options={meta.complaintCategory.map((v) => ({ value: v, label: tEnum(t, v) }))} />
                  </Form.Item>
                  <Form.Item name="governorate" label={t('f.governorate')}>
                    <Select allowClear showSearch optionFilterProp="label" options={meta.governorate.map((v) => ({ value: v, label: tEnum(t, v) }))} />
                  </Form.Item>
                  <Form.Item name="description" label={t('f.description')} rules={[{ required: true, min: 10 }]}>
                    <Input.TextArea rows={5} />
                  </Form.Item>
                  <Form.Item>
                    <Checkbox checked={anon} onChange={(e) => setAnon(e.target.checked)}>{t('pages.anonymous')}</Checkbox>
                  </Form.Item>
                  {!anon && (
                    <>
                      <Form.Item name="name" label={t('f.complainantName')}><Input /></Form.Item>
                      <Form.Item name="contact" label={t('f.complainantContact')}><Input /></Form.Item>
                    </>
                  )}
                  <Button type="primary" htmlType="submit" block loading={loading} size="large">{t('common.submit')}</Button>
                </Form>
              ),
            },
            {
              key: 'track',
              label: t('pages.trackComplaint'),
              children: (
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Space.Compact style={{ width: '100%' }}>
                    <Input dir="ltr" placeholder="SMR-XXXXXXXXXX" value={trackRef} onChange={(e) => setTrackRef(e.target.value)} />
                    <Button type="primary" onClick={track}>{t('common.search')}</Button>
                  </Space.Compact>
                  {tracked && (
                    <Alert
                      type="info"
                      message={`${t('pages.complaintStatus')}: ${tEnum(t, tracked.status === 'in_progress' ? 'in_progress_public' : tracked.status)}`}
                      description={`${t('f.referenceCode')}: ${tracked.referenceCode} — ${fmtDateTime(tracked.receivedAt)}`}
                    />
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
