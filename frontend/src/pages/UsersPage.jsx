import { useEffect, useState } from 'react';
import { App, Button, Card, Col, Drawer, Form, Input, Modal, Popconfirm, Row, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, KeyOutlined, LockOutlined, PlusOutlined, ReloadOutlined, UnlockOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import LookupSelect from '../components/LookupSelect';
import { EnumSelect } from '../components/EnumSelect';
import { displayName } from '../i18n';
import { fmtDateTime } from '../services/format';

export default function UsersPage() {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const lang = i18n.language;

  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tempPass, setTempPass] = useState(null);
  const [form] = Form.useForm();

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['/users', page, q],
    queryFn: async () => (await api.get('/users', { params: { page, pageSize: 20, q: q || undefined } })).data,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['/users'] });

  const openCreate = () => {
    setEditing({});
  };
  const openEdit = (u) => {
    setEditing(u);
  };

  useEffect(() => {
    if (!editing) return;
    form.resetFields();
    if (editing.id) {
      form.setFieldsValue({ ...editing, roleIds: (editing.roles || []).map((r) => r.id) });
    } else {
      form.setFieldsValue({ locale: 'ar', isActive: true, mustChangePassword: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const save = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      if (editing.id) {
        await api.put(`/users/${editing.id}`, values);
      } else {
        const res = await api.post('/users', values);
        if (res.data.temporaryPassword) setTempPass(res.data.temporaryPassword);
      }
      message.success(t('common.saved'));
      setEditing(null);
      invalidate();
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = (u) => {
    modal.confirm({
      title: `${t('pages.resetPassword')} — ${u.fullName}؟`,
      onOk: async () => {
        try {
          const res = await api.post(`/users/${u.id}/reset-password`);
          setTempPass(res.data.temporaryPassword);
          invalidate();
        } catch (e) {
          message.error(errorMessage(e, t));
        }
      },
    });
  };

  const toggleStatus = async (u) => {
    try {
      await api.patch(`/users/${u.id}/status`, { isActive: !u.isActive });
      message.success(t('common.done'));
      invalidate();
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const unlock = async (u) => {
    await api.post(`/users/${u.id}/unlock`);
    message.success(t('common.done'));
    invalidate();
  };

  const remove = async (u) => {
    try {
      await api.delete(`/users/${u.id}`);
      message.success(t('common.deleted'));
      invalidate();
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const columns = [
    { title: t('f.fullName'), dataIndex: 'fullName' },
    { title: t('f.email'), dataIndex: 'email', render: (v) => <span dir="ltr">{v}</span> },
    {
      title: t('f.roles'),
      render: (_, r) => (r.roles || []).map((role) => <Tag key={role.id} color="green">{lang === 'en' ? role.nameEn : role.nameAr}</Tag>),
    },
    { title: t('f.officeId'), render: (_, r) => displayName(r.office, lang) },
    {
      title: t('f.status'),
      render: (_, r) => (
        <Space>
          <Tag color={r.isActive ? 'success' : 'default'}>{r.isActive ? t('ev.active') : t('ev.inactive')}</Tag>
          {r.isLocked && <Tag color="error">{t('f.isLocked')}</Tag>}
        </Space>
      ),
    },
    { title: t('f.lastLoginAt'), dataIndex: 'lastLoginAt', render: fmtDateTime },
    {
      title: t('common.actions'),
      fixed: 'right',
      width: 180,
      render: (_, r) => (
        <Space size={2}>
          {can('users:update') && (
            <>
              <Tooltip title={t('common.edit')}><Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} /></Tooltip>
              <Tooltip title={t('pages.resetPassword')}><Button type="text" size="small" icon={<KeyOutlined />} onClick={() => resetPassword(r)} /></Tooltip>
              {r.isLocked && <Tooltip title={t('pages.unlock')}><Button type="text" size="small" icon={<UnlockOutlined />} onClick={() => unlock(r)} /></Tooltip>}
              <Tooltip title={r.isActive ? t('pages.deactivate') : t('pages.activate')}><Button type="text" size="small" icon={<LockOutlined />} onClick={() => toggleStatus(r)} /></Tooltip>
            </>
          )}
          {can('users:delete') && (
            <Popconfirm title={t('common.deleteConfirm')} okButtonProps={{ danger: true }} onConfirm={() => remove(r)}>
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('menu.users')}
        extra={can('users:create') && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>{t('common.add')}</Button>}
      />
      <Card>
        <div className="table-toolbar">
          <Input.Search allowClear placeholder={t('common.search')} style={{ width: 260 }} onSearch={(v) => { setQ(v); setPage(1); }} />
          <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
        </div>
        <Table
          rowKey="id"
          size="middle"
          loading={isFetching}
          columns={columns}
          dataSource={data ? data.data : []}
          scroll={{ x: 'max-content' }}
          pagination={{ current: page, pageSize: 20, total: data ? data.meta.total : 0, onChange: setPage }}
        />
      </Card>

      <Drawer
        title={editing && editing.id ? t('common.edit') : t('common.add')}
        open={!!editing}
        onClose={() => setEditing(null)}
        width={Math.min(window.innerWidth, 640)}
        destroyOnClose
        extra={<Space><Button onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button type="primary" loading={saving} onClick={save}>{t('common.save')}</Button></Space>}
      >
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            <Col xs={24} md={12}><Form.Item name="fullName" label={t('f.fullName')} rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="email" label={t('f.email')} rules={[{ required: true, type: 'email' }]}><Input dir="ltr" /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="phone" label={t('f.phone')}><Input dir="ltr" /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="locale" label={t('f.locale')}><EnumSelect enumKey="locale" allowClear={false} /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="officeId" label={t('f.officeId')}><LookupSelect resource="offices" /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="departmentId" label={t('f.departmentId')}><LookupSelect resource="departments" /></Form.Item></Col>
            <Col span={24}><Form.Item name="roleIds" label={t('f.roles')} extra={t('pages.pseaWarning')}><LookupSelect resource="roles" mode="multiple" /></Form.Item></Col>
            {editing && !editing.id && (
              <Col xs={24} md={12}><Form.Item name="password" label={t('f.password')} extra={t('auth.passwordPolicy')}><Input.Password placeholder="Leave empty to auto-generate" /></Form.Item></Col>
            )}
            <Col xs={12}><Form.Item name="isActive" label={t('f.isActive')} valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
        </Form>
      </Drawer>

      <Modal open={!!tempPass} title={t('pages.tempPassword')} onCancel={() => setTempPass(null)} footer={<Button type="primary" onClick={() => setTempPass(null)}>{t('common.close')}</Button>}>
        <Typography.Paragraph copyable code style={{ fontSize: 18, textAlign: 'center', padding: 12 }}>{tempPass}</Typography.Paragraph>
      </Modal>
    </>
  );
}
