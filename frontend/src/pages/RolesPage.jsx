import { useState } from 'react';
import { App, Button, Card, Checkbox, Col, Drawer, Form, Input, InputNumber, Popconfirm, Row, Space, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { EnumSelect, StatusTag } from '../components/EnumSelect';

export default function RolesPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const lang = i18n.language;

  const [editing, setEditing] = useState(null);
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const { data: roles, isFetching } = useQuery({ queryKey: ['/roles'], queryFn: async () => (await api.get('/roles')).data.data });
  const { data: catalogue } = useQuery({ queryKey: ['/roles/catalogue'], queryFn: async () => (await api.get('/roles/catalogue')).data.data });

  const openCreate = () => {
    form.resetFields();
    form.setFieldsValue({ dataScope: 'office', clearanceLevel: 1 });
    setSelectedPerms(['dashboard:view']);
    setEditing({});
  };
  const openEdit = (r) => {
    form.resetFields();
    form.setFieldsValue(r);
    setSelectedPerms(r.permissions || []);
    setEditing(r);
  };

  const togglePerm = (key, checked) =>
    setSelectedPerms((prev) => (checked ? [...new Set([...prev, key])] : prev.filter((k) => k !== key)));

  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const payload = { ...values, permissions: selectedPerms };
      if (editing.id) await api.put(`/roles/${editing.id}`, payload);
      else await api.post('/roles', payload);
      message.success(t('common.saved'));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['/roles'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r) => {
    try {
      await api.delete(`/roles/${r.id}`);
      message.success(t('common.deleted'));
      qc.invalidateQueries({ queryKey: ['/roles'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const columns = [
    { title: t('f.nameAr'), dataIndex: 'nameAr' },
    { title: t('f.nameEn'), dataIndex: 'nameEn' },
    { title: t('f.dataScope'), dataIndex: 'dataScope', render: (v) => <StatusTag value={v} /> },
    { title: t('f.clearanceLevel'), dataIndex: 'clearanceLevel' },
    { title: t('pages.userCount'), dataIndex: 'userCount' },
    { title: t('pages.permissionsMatrix'), render: (_, r) => <Tag color="green">{(r.permissions || []).length}</Tag> },
    {
      title: t('common.actions'),
      render: (_, r) => (
        <Space>
          {can('roles:update') && <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />}
          {can('roles:delete') && !r.isSystem && (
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
        title={t('menu.roles')}
        extra={can('roles:create') && <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>{t('common.add')}</Button>}
      />
      <Card>
        <Table rowKey="id" size="middle" loading={isFetching} columns={columns} dataSource={roles || []} pagination={false} scroll={{ x: 'max-content' }} />
      </Card>

      <Drawer
        title={editing && editing.id ? `${t('common.edit')} — ${lang === 'en' ? editing.nameEn : editing.nameAr}` : t('common.add')}
        open={!!editing}
        onClose={() => setEditing(null)}
        width={Math.min(window.innerWidth, 860)}
        destroyOnClose
        extra={<Space><Button onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button type="primary" loading={saving} onClick={save}>{t('common.save')}</Button></Space>}
      >
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            <Col xs={24} md={8}><Form.Item name="key" label={t('f.key')} rules={[{ required: true }]}><Input dir="ltr" disabled={editing && editing.isSystem} /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="nameAr" label={t('f.nameAr')} rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="nameEn" label={t('f.nameEn')} rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="dataScope" label={t('f.dataScope')} rules={[{ required: true }]}><EnumSelect enumKey="dataScope" allowClear={false} /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="clearanceLevel" label={t('f.clearanceLevel')} rules={[{ required: true }]}><InputNumber min={1} max={4} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
        </Form>

        {catalogue && (
          <div style={{ marginTop: 12 }}>
            <h4>{t('pages.permissionsMatrix')}</h4>
            {Object.entries(catalogue.modules).map(([mod, def]) => (
              <Card key={mod} size="small" title={lang === 'en' ? def.en : def.ar} style={{ marginBottom: 8 }}>
                <Space wrap size="middle">
                  {def.actions.map((act) => {
                    const key = `${mod}:${act}`;
                    const label = catalogue.actionLabels[act] ? (lang === 'en' ? catalogue.actionLabels[act].en : catalogue.actionLabels[act].ar) : act;
                    const disabled = mod === 'psea' && !can('psea:manage_access');
                    return (
                      <Checkbox key={key} checked={selectedPerms.includes(key)} disabled={disabled} onChange={(e) => togglePerm(key, e.target.checked)}>
                        {label}
                      </Checkbox>
                    );
                  })}
                </Space>
              </Card>
            ))}
          </div>
        )}
      </Drawer>
    </>
  );
}
