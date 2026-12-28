import { useState } from 'react';
import { Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from 'antd';
import { DeleteOutlined, EditOutlined, MinusCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api from '../services/api';
import PageHeader from '../components/PageHeader';
import LookupSelect from '../components/LookupSelect';

const errMsg = (e, t) => (e.response && e.response.data && e.response.data.message) || t('common.error');

function ApproverRef({ type, value, onChange }) {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const { data: roles } = useQuery({ queryKey: ['/roles'], enabled: type === 'role', queryFn: async () => (await api.get('/roles')).data.data });
  const { data: catalogue } = useQuery({ queryKey: ['/roles/catalogue'], enabled: type === 'permission', queryFn: async () => (await api.get('/roles/catalogue')).data.data });
  if (type === 'user') return <LookupSelect resource="users" value={value} onChange={onChange} />;
  if (type === 'role') {
    return <Select showSearch optionFilterProp="label" value={value} onChange={onChange}
      options={(roles || []).map((r) => ({ value: r.key, label: lang === 'en' ? r.nameEn : r.nameAr }))} />;
  }
  const opts = Object.entries((catalogue && catalogue.modules) || {}).flatMap(([m, def]) =>
    def.actions.map((a) => ({ value: `${m}:${a}`, label: `${def[lang]} › ${a}` })));
  return <Select showSearch optionFilterProp="label" value={value} onChange={onChange} options={opts} />;
}

export default function ApprovalWorkflowsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const [editing, setEditing] = useState(null); // null | 'new' | workflow
  const { data, isLoading } = useQuery({ queryKey: ['approvals', 'workflows'], queryFn: async () => (await api.get('/approvals/workflows')).data.data });

  const save = useMutation({
    mutationFn: async (v) => {
      const body = {
        ...v,
        steps: v.steps.map((s) => ({ ...s, minAmount: s.minAmount ?? null, maxAmount: s.maxAmount ?? null, requireSod: s.requireSod !== false })),
      };
      return editing === 'new' ? api.post('/approvals/workflows', body) : api.put(`/approvals/workflows/${editing.id}`, body);
    },
    onSuccess: () => { message.success(t('common.done')); setEditing(null); qc.invalidateQueries({ queryKey: ['approvals'] }); },
    onError: (e) => message.error(errMsg(e, t)),
  });
  const remove = async (id) => { await api.delete(`/approvals/workflows/${id}`); qc.invalidateQueries({ queryKey: ['approvals'] }); };

  const openEditor = (wf) => {
    setEditing(wf);
    form.setFieldsValue(wf === 'new'
      ? { isActive: true, uniqueApprovers: true, steps: [{ approverType: 'permission', requireSod: true }] }
      : { ...wf });
  };

  return (
    <div>
      <PageHeader title={t('approvals.workflows')} subtitle={t('approvals.workflowsHelp')}
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor('new')}>{t('common.add')}</Button>} />
      <Card>
        <Table rowKey="id" loading={isLoading} dataSource={data} pagination={false} size="small"
          columns={[
            { title: t('approvals.key'), dataIndex: 'key', render: (k) => <code>{k}</code> },
            { title: t('approvals.name'), render: (_, r) => `${r.nameAr} / ${r.nameEn}` },
            { title: t('approvals.stages'), render: (_, r) => r.steps.map((s) => <Tag key={s.id}>{s.stepOrder}. {s.nameAr}{s.minAmount !== null || s.maxAmount !== null ? ` (${s.minAmount ?? 0}–${s.maxAmount ?? '∞'})` : ''}</Tag>) },
            { title: t('approvals.status'), dataIndex: 'isActive', render: (v) => <Tag color={v ? 'green' : 'default'}>{v ? t('approvals.active') : t('approvals.inactive')}</Tag> },
            { title: '', render: (_, r) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEditor(r)} />
                <Popconfirm title={t('common.deleteConfirm')} onConfirm={() => remove(r.id)}><Button size="small" danger icon={<DeleteOutlined />} /></Popconfirm>
              </Space>
            ) },
          ]} />
      </Card>

      <Modal open={!!editing} onCancel={() => setEditing(null)} width={760} destroyOnClose
        title={editing === 'new' ? t('common.add') : t('common.edit')} confirmLoading={save.isPending}
        onOk={async () => save.mutate(await form.validateFields())}>
        <Form form={form} layout="vertical">
          <Space style={{ width: '100%' }} align="start" wrap>
            <Form.Item name="key" label={t('approvals.key')} rules={[{ required: true, pattern: /^[a-z0-9_]+$/ }]}><Input disabled={editing !== 'new'} dir="ltr" /></Form.Item>
            <Form.Item name="nameAr" label="الاسم (AR)" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="nameEn" label="Name (EN)" rules={[{ required: true }]}><Input dir="ltr" /></Form.Item>
          </Space>
          <Space size="large">
            <Form.Item name="isActive" label={t('approvals.active')} valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="uniqueApprovers" label={t('approvals.uniqueApprovers')} valuePropName="checked"><Switch /></Form.Item>
          </Space>
          <Form.List name="steps">
            {(fields, { add, remove: rm }) => (
              <>
                {fields.map((f, i) => (
                  <Card key={f.key} size="small" style={{ marginBottom: 8 }} title={`${t('approvals.stage')} ${i + 1}`}
                    extra={fields.length > 1 && <MinusCircleOutlined onClick={() => rm(f.name)} />}>
                    <Space wrap align="start">
                      <Form.Item name={[f.name, 'nameAr']} label="AR" rules={[{ required: true }]}><Input /></Form.Item>
                      <Form.Item name={[f.name, 'nameEn']} label="EN" rules={[{ required: true }]}><Input dir="ltr" /></Form.Item>
                      <Form.Item name={[f.name, 'approverType']} label={t('approvals.approverType')} rules={[{ required: true }]}>
                        <Select style={{ width: 140 }} options={['role', 'permission', 'user'].map((x) => ({ value: x, label: t(`approvals.at.${x}`) }))} />
                      </Form.Item>
                      <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => (
                          <Form.Item name={[f.name, 'approverRef']} label={t('approvals.approver')} rules={[{ required: true }]} style={{ minWidth: 240 }}>
                            <ApproverRef type={getFieldValue(['steps', f.name, 'approverType'])} />
                          </Form.Item>
                        )}
                      </Form.Item>
                      <Form.Item name={[f.name, 'minAmount']} label={t('approvals.minAmount')}><InputNumber min={0} /></Form.Item>
                      <Form.Item name={[f.name, 'maxAmount']} label={t('approvals.maxAmount')}><InputNumber min={0} /></Form.Item>
                      <Form.Item name={[f.name, 'requireSod']} label={t('approvals.sod')} valuePropName="checked"><Switch /></Form.Item>
                    </Space>
                  </Card>
                ))}
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ approverType: 'permission', requireSod: true })}>{t('approvals.addStage')}</Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>
    </div>
  );
}
