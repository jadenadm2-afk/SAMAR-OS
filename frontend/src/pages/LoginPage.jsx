import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { App, Button, Card, Form, Input, Space, Typography } from 'antd';
import { GlobalOutlined, LockOutlined, MailOutlined, SafetyOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { errorMessage } from '../services/api';

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const { login } = useAuth();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const rtl = i18n.language === 'ar';

  const onFinish = async ({ email, password }) => {
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.mustChangePassword) navigate('/profile?tab=password', { replace: true });
      else navigate('/', { replace: true });
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <Card className="login-card" variant="borderless">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
          <Button type="text" size="small" icon={<GlobalOutlined />} onClick={() => i18n.changeLanguage(rtl ? 'en' : 'ar')}>
            {rtl ? 'English' : 'العربية'}
          </Button>
        </div>
        <img src="/logo.png" alt="SAMAR" className="login-logo" />
        <Typography.Title level={4} style={{ textAlign: 'center', color: '#1E5631', marginTop: 8, marginBottom: 4 }}>
          {t('auth.welcome')}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center', marginBottom: 20 }}>
          {t('auth.loginHint')}
        </Typography.Paragraph>
        <Form layout="vertical" onFinish={onFinish} size="large">
          <Form.Item name="email" label={t('auth.email')} rules={[{ required: true, type: 'email', message: t('common.required') }]}>
            <Input prefix={<MailOutlined />} dir="ltr" placeholder="admin@samar.org" autoComplete="username" />
          </Form.Item>
          <Form.Item name="password" label={t('auth.password')} rules={[{ required: true, message: t('common.required') }]}>
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading} style={{ height: 44, fontWeight: 600 }}>
            {t('auth.login')}
          </Button>
        </Form>
        <div style={{ textAlign: 'center', marginTop: 18 }}>
          <Space>
            <SafetyOutlined style={{ color: '#4E8B3A' }} />
            <Link to="/report-concern">{t('auth.reportConcern')}</Link>
          </Space>
        </div>
      </Card>
    </div>
  );
}
