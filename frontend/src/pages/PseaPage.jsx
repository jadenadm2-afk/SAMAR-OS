import { useState } from 'react';
import { Alert, App, Button, Card, Col, Descriptions, Drawer, Form, Input, List, Modal, Row, Space, Statistic, Switch, Table } from 'antd';
import { EyeOutlined, PlusOutlined, SafetyOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { EnumSelect, StatusTag } from '../components/EnumSelect';
import LookupSelect from '../components/LookupSelect';
import { fmtDate, fmtDateTime } from '../services/format';
import { tEnum } from '../i18n';

const Banner = ({ t }) => (
  <div className="confidential-banner">
    <SafetyOutlined /> {t('pages.confidentialNotice')}
  </div>
);

export function PseaComplaintsPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [caseModal, setCaseModal] = useState(null);
  const [form] = Form.useForm();
  const [caseForm] = Form.useForm();

  const { data, isFetching } = useQuery({
    queryKey: ['/psea/complaints', page],
    queryFn: async () => (await api.get('/psea/complaints', { params: { page, pageSize: 20 } })).data,
  });

  const viewDetail = async (id) => {
    try {
      const res = await api.get(`/psea/complaints/${id}`);
      setDetail(res.data.data);
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const create = async () => {
    const v = await form.validateFields();
    try {
      await api.post('/psea/complaints', v);
      message.success(t('common.saved'));
      setOpen(false);
      form.resetFields();
      qc.invalidateQueries({ queryKey: ['/psea/complaints'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const openCase = async () => {
    const v = await caseForm.validateFields();
    try {
      await api.post(`/psea/complaints/${caseModal.id}/open-case`, v);
      message.success(t('common.done'));
      setCaseModal(null);
      caseForm.resetFields();
      qc.invalidateQueries({ queryKey: ['/psea/complaints'] });
      if (detail) viewDetail(detail.id);
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  return (
    <>
      <PageHeader title={t('menu.complaints')} extra={can('psea:create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>{t('common.add')}</Button>} />
      <Banner t={t} />
      <Card>
        <Table
          rowKey="id"
          size="middle"
          loading={isFetching}
          dataSource={data ? data.data : []}
          pagination={{ current: page, pageSize: 20, total: data ? data.meta.total : 0, onChange: setPage }}
          columns={[
            { title: t('f.referenceCode'), dataIndex: 'referenceCode' },
            { title: t('f.channel'), dataIndex: 'channel', render: (v) => <StatusTag value={v} /> },
            { title: t('f.category'), dataIndex: 'category', render: (v) => <StatusTag value={v} /> },
            { title: t('f.sensitivity'), dataIndex: 'sensitivity', render: (v) => <StatusTag value={v} /> },
            { title: t('f.governorate'), dataIndex: 'governorate', render: (v) => tEnum(t, v) },
            { title: t('f.status'), dataIndex: 'status', render: (v) => <StatusTag value={v} /> },
            { title: t('f.createdAt'), dataIndex: 'receivedAt', render: fmtDateTime },
            { title: t('common.actions'), render: (_, r) => <Button type="text" icon={<EyeOutlined />} onClick={() => viewDetail(r.id)} /> },
          ]}
        />
      </Card>

      <Drawer title={t('common.add')} open={open} onClose={() => setOpen(false)} width={640} extra={<Button type="primary" onClick={create}>{t('common.save')}</Button>}>
        <Form form={form} layout="vertical" initialValues={{ channel: 'hotline', category: 'other', sensitivity: 'sensitive', isAnonymous: true }}>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="channel" label={t('f.channel')}><EnumSelect enumKey="complaintChannel" allowClear={false} /></Form.Item></Col>
            <Col span={12}><Form.Item name="category" label={t('f.category')}><EnumSelect enumKey="complaintCategory" allowClear={false} /></Form.Item></Col>
            <Col span={12}><Form.Item name="sensitivity" label={t('f.sensitivity')}><EnumSelect enumKey="complaintSensitivity" allowClear={false} /></Form.Item></Col>
            <Col span={12}><Form.Item name="governorate" label={t('f.governorate')}><EnumSelect enumKey="governorate" /></Form.Item></Col>
            <Col span={12}><Form.Item name="isAnonymous" label={t('f.isAnonymous')} valuePropName="checked"><Switch /></Form.Item></Col>
            <Col span={12}><Form.Item name="complainantName" label={t('f.complainantName')}><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="complainantContact" label={t('f.complainantContact')}><Input /></Form.Item></Col>
            <Col span={24}><Form.Item name="description" label={t('f.description')} rules={[{ required: true }]}><Input.TextArea rows={4} /></Form.Item></Col>
          </Row>
        </Form>
      </Drawer>

      <Drawer
        title={detail ? detail.referenceCode : ''}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={720}
        extra={detail && !['closed', 'rejected'].includes(detail.status) && can('psea:create') && <Button type="primary" onClick={() => setCaseModal(detail)}>{t('wf.openCase')}</Button>}
      >
        {detail && (
          <>
            {detail.identityHidden && <Alert type="warning" showIcon message={t('pages.identityHidden')} style={{ marginBottom: 12 }} />}
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label={t('f.referenceCode')}>{detail.referenceCode}</Descriptions.Item>
              <Descriptions.Item label={t('f.status')}><StatusTag value={detail.status} /></Descriptions.Item>
              <Descriptions.Item label={t('f.category')}><StatusTag value={detail.category} /></Descriptions.Item>
              <Descriptions.Item label={t('f.channel')}><StatusTag value={detail.channel} /></Descriptions.Item>
              {detail.complainantName && <Descriptions.Item label={t('f.complainantName')}>{detail.complainantName}</Descriptions.Item>}
              {detail.complainantContact && <Descriptions.Item label={t('f.complainantContact')}>{detail.complainantContact}</Descriptions.Item>}
              <Descriptions.Item label={t('f.description')} span={2}>{detail.description || '—'}</Descriptions.Item>
            </Descriptions>
          </>
        )}
      </Drawer>

      <Modal open={!!caseModal} title={t('wf.openCase')} onCancel={() => setCaseModal(null)} onOk={openCase}>
        <Form form={caseForm} layout="vertical" initialValues={{ priority: 'high' }}>
          <Form.Item name="title" label={t('f.title')} rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="caseManagerId" label={t('f.caseManagerId')} rules={[{ required: true }]}><LookupSelect resource="users" /></Form.Item>
          <Form.Item name="priority" label={t('f.priority')}><EnumSelect enumKey="casePriority" allowClear={false} /></Form.Item>
          <Form.Item name="summary" label={t('f.summary')}><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

export function PseaCasesPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [detail, setDetail] = useState(null);
  const [actionText, setActionText] = useState({ type: '', notes: '' });
  const [closeReason, setCloseReason] = useState('');
  const [closeOpen, setCloseOpen] = useState(false);

  const { data, isFetching } = useQuery({ queryKey: ['/psea/cases'], queryFn: async () => (await api.get('/psea/cases', { params: { pageSize: 50 } })).data });

  const viewDetail = async (id) => setDetail((await api.get(`/psea/cases/${id}`)).data.data);

  const addAction = async () => {
    if (!actionText.type.trim()) return;
    await api.post(`/psea/cases/${detail.id}/actions`, { actionType: actionText.type, notes: actionText.notes });
    message.success(t('common.saved'));
    setActionText({ type: '', notes: '' });
    viewDetail(detail.id);
  };

  const closeCase = async () => {
    try {
      await api.post(`/psea/cases/${detail.id}/close`, { reason: closeReason });
      message.success(t('common.done'));
      setCloseOpen(false);
      setCloseReason('');
      qc.invalidateQueries({ queryKey: ['/psea/cases'] });
      viewDetail(detail.id);
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  return (
    <>
      <PageHeader title={t('menu.cases')} />
      <Banner t={t} />
      <Card>
        <Table
          rowKey="id"
          size="middle"
          loading={isFetching}
          dataSource={data ? data.data : []}
          columns={[
            { title: t('f.caseNumber'), dataIndex: 'caseNumber' },
            { title: t('f.title'), dataIndex: 'title' },
            { title: t('f.priority'), dataIndex: 'priority', render: (v) => <StatusTag value={v} /> },
            { title: t('f.status'), dataIndex: 'status', render: (v) => <StatusTag value={v} /> },
            { title: t('f.responseDeadline'), dataIndex: 'responseDeadline', render: fmtDate },
            { title: t('common.actions'), render: (_, r) => <Button type="text" icon={<EyeOutlined />} onClick={() => viewDetail(r.id)} /> },
          ]}
        />
      </Card>

      <Drawer
        title={detail ? `${detail.caseNumber} — ${detail.title}` : ''}
        open={!!detail}
        onClose={() => setDetail(null)}
        width={760}
        extra={detail && detail.status !== 'closed' && can('psea:approve') && <Button danger onClick={() => setCloseOpen(true)}>{t('wf.close')}</Button>}
      >
        {detail && (
          <>
            <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
              <Descriptions.Item label={t('f.status')}><StatusTag value={detail.status} /></Descriptions.Item>
              <Descriptions.Item label={t('f.priority')}><StatusTag value={detail.priority} /></Descriptions.Item>
              <Descriptions.Item label={t('f.summary')} span={2}>{detail.summary || '—'}</Descriptions.Item>
            </Descriptions>
            {detail.status !== 'closed' && can('psea:update') && (
              <Card size="small" title={t('wf.addAction')} style={{ marginBottom: 16 }}>
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Input placeholder={t('f.actionType')} value={actionText.type} onChange={(e) => setActionText((s) => ({ ...s, type: e.target.value }))} />
                  <Input.TextArea rows={2} placeholder={t('f.notes')} value={actionText.notes} onChange={(e) => setActionText((s) => ({ ...s, notes: e.target.value }))} />
                  <Button type="primary" onClick={addAction}>{t('common.add')}</Button>
                </Space>
              </Card>
            )}
            <List
              size="small"
              header={<strong>{t('common.actions')}</strong>}
              dataSource={detail.actions || []}
              renderItem={(a) => <List.Item><List.Item.Meta title={`${a.actionType} — ${fmtDateTime(a.actionDate)}`} description={a.notes} /></List.Item>}
            />
          </>
        )}
      </Drawer>

      <Modal open={closeOpen} title={t('wf.close')} onCancel={() => setCloseOpen(false)} onOk={closeCase} okButtonProps={{ danger: true }}>
        <Input.TextArea rows={3} placeholder={t('f.closureReason')} value={closeReason} onChange={(e) => setCloseReason(e.target.value)} />
      </Modal>
    </>
  );
}

export function PseaStatsPage() {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['/psea/stats'], queryFn: async () => (await api.get('/psea/complaints/stats/summary')).data.data });
  return (
    <>
      <PageHeader title={t('menu.pseaStats')} />
      <Alert type="info" showIcon message={t('pages.anonStats')} style={{ marginBottom: 16 }} />
      {data && (
        <>
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={8}><Card size="small" className="stat-card"><Statistic title={t('common.total')} value={data.total} /></Card></Col>
            <Col xs={8}><Card size="small" className="stat-card"><Statistic title={t('dashboard.openCases')} value={data.openCases} /></Card></Col>
            <Col xs={8}><Card size="small" className="stat-card"><Statistic title={t('ev.closed')} value={data.closedCases} /></Card></Col>
          </Row>
          <Row gutter={[12, 12]}>
            {['byCategory', 'byStatus', 'byChannel', 'byGovernorate'].map((k) => (
              <Col key={k} xs={24} md={12}>
                <Card size="small" title={k}>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(r, i) => i}
                    dataSource={data[k] || []}
                    columns={[
                      { title: t('f.category'), dataIndex: 'key', render: (v) => tEnum(t, v) },
                      { title: t('common.total'), dataIndex: 'count', render: (v) => (v === null ? '<3' : v) },
                    ]}
                  />
                </Card>
              </Col>
            ))}
          </Row>
        </>
      )}
    </>
  );
}
