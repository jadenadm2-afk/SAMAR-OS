import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, DatePicker, Descriptions, Drawer, Form, Input, InputNumber, Modal, Select, Space, Steps, Table, Tabs, Tag, Timeline, Typography, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import LookupSelect from '../components/LookupSelect';

const STATUS_COLOR = { pending: 'processing', approved: 'success', rejected: 'error', returned: 'warning', cancelled: 'default' };
const errMsg = (e, t) => (e.response && e.response.data && e.response.data.message) || t('common.error');

function useWfName() {
  const { i18n } = useTranslation();
  return (o) => (o ? (i18n.language === 'en' ? o.nameEn || o.nameAr : o.nameAr) : '');
}

function RequestTable({ rows, loading, onOpen, pagination }) {
  const { t } = useTranslation();
  const wfName = useWfName();
  return (
    <Table rowKey="id" size="small" loading={loading} dataSource={rows} pagination={pagination || { pageSize: 15 }} scroll={{ x: 'max-content' }}
      onRow={(r) => ({ onClick: () => onOpen(r.id), style: { cursor: 'pointer' } })}
      columns={[
        { title: t('approvals.reference'), dataIndex: 'referenceNumber' },
        { title: t('approvals.subject'), dataIndex: 'title' },
        { title: t('approvals.type'), render: (_, r) => (r.workflow ? wfName(r.workflow) : r.entityType) },
        { title: t('approvals.amount'), dataIndex: 'amount', render: (v, r) => (v === null || v === undefined ? '-' : `${Number(v).toLocaleString()} ${r.currency || ''}`) },
        { title: t('approvals.stage'), render: (_, r) => (r.status === 'pending' && r.steps[r.currentStep] ? wfName(r.steps[r.currentStep]) : '-') },
        { title: t('approvals.requester'), render: (_, r) => (r.requester ? r.requester.fullName : '-') },
        { title: t('approvals.status'), dataIndex: 'status', render: (s) => <Tag color={STATUS_COLOR[s]}>{t(`approvals.st.${s}`)}</Tag> },
        { title: t('approvals.date'), dataIndex: 'createdAt', render: (d) => dayjs(d).format('YYYY-MM-DD HH:mm') },
      ]} />
  );
}

function RequestDrawer({ id, onClose }) {
  const { t } = useTranslation();
  const wfName = useWfName();
  const qc = useQueryClient();
  const [dlg, setDlg] = useState(null); // { action, label, needComment }
  const [form] = Form.useForm();
  const { data: req, isLoading, refetch } = useQuery({
    queryKey: ['approval', id], enabled: !!id,
    queryFn: async () => (await api.get(`/approvals/${id}`)).data.data,
  });
  const run = useMutation({
    mutationFn: async ({ action, body }) => (await api.post(`/approvals/${id}/${action}`, body)).data,
    onSuccess: () => {
      message.success(t('common.done'));
      setDlg(null); form.resetFields();
      refetch(); qc.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (e) => message.error(errMsg(e, t)),
  });
  const open = (action, needComment = false) => { setDlg({ action, needComment }); form.resetFields(); };
  const submit = async () => {
    const v = await form.validateFields();
    run.mutate({ action: dlg.action, body: v });
  };
  const actionName = { approve: 'approve', reject: 'reject', return: 'return', delegate: 'delegate', cancel: 'cancel', resubmit: 'resubmit' };

  return (
    <Drawer open={!!id} onClose={onClose} width={560} loading={isLoading} title={req ? `${req.referenceNumber} · ${req.title}` : ''}>
      {req && (
        <>
          <Descriptions size="small" column={1} bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label={t('approvals.status')}><Tag color={STATUS_COLOR[req.status]}>{t(`approvals.st.${req.status}`)}</Tag></Descriptions.Item>
            <Descriptions.Item label={t('approvals.type')}>{req.workflow ? wfName(req.workflow) : req.entityType}</Descriptions.Item>
            <Descriptions.Item label={t('approvals.requester')}>{req.requester && req.requester.fullName}</Descriptions.Item>
            {req.amount !== null && <Descriptions.Item label={t('approvals.amount')}>{Number(req.amount).toLocaleString()} {req.currency}</Descriptions.Item>}
            <Descriptions.Item label={t('approvals.record')}><Typography.Text code>{req.entityType} / {req.entityId}</Typography.Text></Descriptions.Item>
          </Descriptions>

          <Steps size="small" direction="vertical" style={{ marginBottom: 16 }}
            current={req.status === 'approved' ? req.steps.length : req.currentStep}
            status={req.status === 'rejected' ? 'error' : req.status === 'returned' ? 'wait' : 'process'}
            items={req.steps.map((s) => ({ title: wfName(s), description: t(`approvals.at.${s.approverType}`) + ': ' + s.approverRef.slice(0, 40) }))} />

          <Space wrap style={{ marginBottom: 16 }}>
            {req.canAct && <Button type="primary" onClick={() => open('approve')}>{t('approvals.approve')}</Button>}
            {req.canAct && <Button danger onClick={() => open('reject', true)}>{t('approvals.reject')}</Button>}
            {req.canAct && <Button onClick={() => open('return', true)}>{t('approvals.return')}</Button>}
            {req.canAct && <Button onClick={() => open('delegate')}>{t('approvals.delegate')}</Button>}
            {req.canResubmit && <Button type="primary" onClick={() => open('resubmit')}>{t('approvals.resubmit')}</Button>}
            {req.canCancel && <Button danger type="dashed" onClick={() => open('cancel')}>{t('approvals.cancel')}</Button>}
          </Space>

          <Typography.Title level={5}>{t('approvals.history')}</Typography.Title>
          <Timeline items={req.actions.map((a) => ({
            color: { approve: 'green', reject: 'red', return: 'orange', cancel: 'gray' }[a.action] || 'blue',
            children: (
              <div>
                <b>{t(`approvals.act.${a.action}`)}</b> — {a.actor ? a.actor.fullName : '-'}
                {a.onBehalfOf && <Tag style={{ marginInlineStart: 6 }}>{t('approvals.onBehalf')}: {a.onBehalfOf.fullName}</Tag>}
                {a.toUser && <Tag style={{ marginInlineStart: 6 }}>→ {a.toUser.fullName}</Tag>}
                <div style={{ fontSize: 12, color: '#888' }}>{dayjs(a.createdAt).format('YYYY-MM-DD HH:mm')}</div>
                {a.comment && <div style={{ background: '#f6f8f5', padding: 6, borderRadius: 6, marginTop: 4 }}>{a.comment}</div>}
              </div>
            ),
          }))} />
        </>
      )}

      <Modal open={!!dlg} onCancel={() => setDlg(null)} onOk={submit} confirmLoading={run.isPending} title={dlg && t(`approvals.${actionName[dlg.action]}`)} destroyOnClose>
        <Form form={form} layout="vertical">
          {dlg && dlg.action === 'delegate' && (
            <Form.Item name="toUserId" label={t('approvals.delegateTo')} rules={[{ required: true }]}><LookupSelect resource="users" /></Form.Item>
          )}
          {dlg && dlg.action === 'resubmit' && (
            <Form.Item name="amount" label={t('approvals.amount')}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
          )}
          <Form.Item name="comment" label={t('approvals.comment')} rules={dlg && dlg.needComment ? [{ required: true, min: 3 }] : []}>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </Drawer>
  );
}

function NewRequestModal({ open, onClose }) {
  const { t } = useTranslation();
  const wfName = useWfName();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const { data: workflows } = useQuery({ queryKey: ['approvals', 'workflows'], enabled: open, queryFn: async () => (await api.get('/approvals/workflows')).data.data });
  const create = useMutation({
    mutationFn: async (v) => (await api.post('/approvals', v)).data,
    onSuccess: () => { message.success(t('common.done')); form.resetFields(); onClose(); qc.invalidateQueries({ queryKey: ['approvals'] }); },
    onError: (e) => message.error(errMsg(e, t)),
  });
  return (
    <Modal open={open} onCancel={onClose} title={t('approvals.newRequest')} onOk={async () => create.mutate(await form.validateFields())} confirmLoading={create.isPending} destroyOnClose>
      <Form form={form} layout="vertical" initialValues={{ entityId: String(Date.now()) }}>
        <Form.Item name="entityType" label={t('approvals.type')} rules={[{ required: true }]}>
          <Select options={(workflows || []).filter((w) => w.isActive).map((w) => ({ value: w.key, label: wfName(w) }))} />
        </Form.Item>
        <Form.Item name="title" label={t('approvals.subject')} rules={[{ required: true, min: 2 }]}><Input /></Form.Item>
        <Space style={{ width: '100%' }} align="start">
          <Form.Item name="amount" label={t('approvals.amount')}><InputNumber min={0} style={{ width: 200 }} /></Form.Item>
          <Form.Item name="currency" label={t('approvals.currency')}><Select allowClear style={{ width: 100 }} options={['USD', 'EUR', 'SDG', 'UGX'].map((c) => ({ value: c, label: c }))} /></Form.Item>
        </Space>
        <Form.Item name="entityId" label={t('approvals.record')} rules={[{ required: true }]} extra={t('approvals.recordHelp')}><Input /></Form.Item>
      </Form>
    </Modal>
  );
}

function Delegations() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const { data, isLoading } = useQuery({ queryKey: ['approvals', 'delegations'], queryFn: async () => (await api.get('/approvals/delegations')).data.data });
  const { data: workflows } = useQuery({ queryKey: ['approvals', 'workflows'], queryFn: async () => (await api.get('/approvals/workflows')).data.data });
  const wfName = useWfName();
  const add = useMutation({
    mutationFn: async (v) => (await api.post('/approvals/delegations', {
      toUserId: v.toUserId, workflowId: v.workflowId || null, reason: v.reason,
      startDate: v.range[0].format('YYYY-MM-DD'), endDate: v.range[1].format('YYYY-MM-DD'),
    })).data,
    onSuccess: () => { message.success(t('common.done')); form.resetFields(); qc.invalidateQueries({ queryKey: ['approvals'] }); },
    onError: (e) => message.error(errMsg(e, t)),
  });
  const revoke = async (id) => { await api.delete(`/approvals/delegations/${id}`); qc.invalidateQueries({ queryKey: ['approvals'] }); };
  void can;
  return (
    <>
      <Card size="small" title={t('approvals.newDelegation')} style={{ marginBottom: 12 }}>
        <Form form={form} layout="inline" onFinish={(v) => add.mutate(v)}>
          <Form.Item name="toUserId" rules={[{ required: true }]} style={{ minWidth: 220 }}><LookupSelect resource="users" placeholder={t('approvals.delegateTo')} /></Form.Item>
          <Form.Item name="range" rules={[{ required: true }]}><DatePicker.RangePicker /></Form.Item>
          <Form.Item name="workflowId" style={{ minWidth: 200 }}><Select allowClear placeholder={t('approvals.allTypes')} options={(workflows || []).map((w) => ({ value: w.id, label: wfName(w) }))} /></Form.Item>
          <Form.Item name="reason"><Input placeholder={t('approvals.reason')} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={add.isPending}>{t('common.add')}</Button>
        </Form>
      </Card>
      <Table rowKey="id" size="small" loading={isLoading} dataSource={data} pagination={false}
        columns={[
          { title: t('approvals.from'), render: (_, r) => r.fromUser && r.fromUser.fullName },
          { title: t('approvals.delegateTo'), render: (_, r) => r.toUser && r.toUser.fullName },
          { title: t('approvals.period'), render: (_, r) => `${r.startDate} → ${r.endDate}` },
          { title: t('approvals.reason'), dataIndex: 'reason' },
          { title: t('approvals.status'), dataIndex: 'isActive', render: (v) => <Tag color={v ? 'green' : 'default'}>{v ? t('approvals.active') : t('approvals.revoked')}</Tag> },
          { title: '', render: (_, r) => r.isActive && <Button size="small" danger onClick={() => revoke(r.id)}>{t('approvals.revoke')}</Button> },
        ]} />
    </>
  );
}

export default function ApprovalsPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [openId, setOpenId] = useState(params.get('id'));
  const [newOpen, setNewOpen] = useState(false);
  const [status, setStatus] = useState(null);
  useEffect(() => { setOpenId(params.get('id')); }, [params]);

  const inbox = useQuery({ queryKey: ['approvals', 'inbox'], queryFn: async () => (await api.get('/approvals/inbox')).data.data, refetchInterval: 60000 });
  const mine = useQuery({ queryKey: ['approvals', 'mine'], queryFn: async () => (await api.get('/approvals/mine')).data.data });
  const all = useQuery({ queryKey: ['approvals', 'all', status], enabled: can('approvals:view'), queryFn: async () => (await api.get('/approvals', { params: { status: status || undefined, limit: 100 } })).data.data });

  const openReq = (id) => { setOpenId(id); setParams({ id }); };
  const close = () => { setOpenId(null); setParams({}); };

  const items = [
    { key: 'inbox', label: <Badge count={(inbox.data || []).length} offset={[10, 0]}>{t('approvals.inbox')}</Badge>, children: <RequestTable rows={inbox.data} loading={inbox.isLoading} onOpen={openReq} /> },
    { key: 'mine', label: t('approvals.mine'), children: <RequestTable rows={mine.data} loading={mine.isLoading} onOpen={openReq} /> },
    ...(can('approvals:view') ? [{
      key: 'all', label: t('approvals.all'),
      children: (
        <>
          <Select allowClear style={{ width: 200, marginBottom: 8 }} placeholder={t('approvals.status')} value={status} onChange={setStatus}
            options={['pending', 'approved', 'rejected', 'returned', 'cancelled'].map((s) => ({ value: s, label: t(`approvals.st.${s}`) }))} />
          <RequestTable rows={all.data} loading={all.isLoading} onOpen={openReq} />
        </>
      ),
    }] : []),
    { key: 'delegations', label: t('approvals.delegations'), children: <Delegations /> },
  ];

  return (
    <div>
      <PageHeader title={t('approvals.title')} subtitle={t('approvals.subtitle')}
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setNewOpen(true)}>{t('approvals.newRequest')}</Button>} />
      {inbox.isError && <Alert type="error" message={t('common.error')} />}
      <Card><Tabs items={items} /></Card>
      <RequestDrawer id={openId} onClose={close} />
      <NewRequestModal open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  );
}
