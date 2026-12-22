import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, App, Button, Card, Form, Input, Select, Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';

export default function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { user, setUser, changePassword } = useAuth();
  const [params] = useSearchParams();
  const [saving, setSaving] = useState(false);

  const saveProfile = async (values) => {
    setSaving(true);
    try {
      const res = await api.put('/auth/me', values);
      setUser(res.data.user);
      if (values.locale) i18n.changeLanguage(values.locale);
      message.success(t('common.saved'));
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
    if (newPassword !== confirmPassword) return message.error(t('auth.passwordMismatch'));
    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      message.success(t('common.saved'));
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <>
      <PageHeader title={t('auth.myAccount')} />
      {user.mustChangePassword && <Alert type="warning" showIcon message={t('auth.mustChange')} style={{ marginBottom: 16 }} />}
      <Card style={{ maxWidth: 640 }}>
        <Tabs
          defaultActiveKey={params.get('tab') === 'password' || user.mustChangePassword ? 'password' : 'profile'}
          items={[
            {
              key: 'profile',
              label: t('auth.profile'),
              children: (
                <Form layout="vertical" initialValues={{ fullName: user.fullName, locale: user.locale }} onFinish={saveProfile}>
                  <Form.Item name="fullName" label={t('f.fullName')} rules={[{ required: true }]}><Input /></Form.Item>
                  <Form.Item label={t('f.email')}><Input value={user.email} disabled dir="ltr" /></Form.Item>
                  <Form.Item name="phone" label={t('f.phone')}><Input dir="ltr" /></Form.Item>
                  <Form.Item name="locale" label={t('f.locale')}>
                    <Select options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" loading={saving}>{t('common.save')}</Button>
                </Form>
              ),
            },
            {
              key: 'password',
              label: t('auth.changePassword'),
              children: (
                <Form layout="vertical" onFinish={savePassword}>
                  <Form.Item name="currentPassword" label={t('auth.currentPassword')} rules={[{ required: true }]}><Input.Password /></Form.Item>
                  <Form.Item name="newPassword" label={t('auth.newPassword')} extra={t('auth.passwordPolicy')} rules={[{ required: true, min: 10 }]}><Input.Password /></Form.Item>
                  <Form.Item name="confirmPassword" label={t('auth.confirmPassword')} rules={[{ required: true }]}><Input.Password /></Form.Item>
                  <Button type="primary" htmlType="submit" loading={saving}>{t('common.save')}</Button>
                </Form>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
