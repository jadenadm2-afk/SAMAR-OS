import { useState } from 'react';
import { App, Button, Card, Col, Drawer, Form, Input, List, Modal, Popconfirm, Row, Space, Table, Tag, Tooltip, Upload } from 'antd';
import { DeleteOutlined, DownloadOutlined, HistoryOutlined, PlusOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { downloadFile, errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { EnumSelect, StatusTag } from '../components/EnumSelect';
import LookupSelect from '../components/LookupSelect';
import { fmtDateTime, fmtSize } from '../services/format';
import { displayName } from '../i18n';

export default function DocumentsPage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const lang = i18n.language;

  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [versionDoc, setVersionDoc] = useState(null);
  const [versionFile, setVersionFile] = useState(null);
  const [versionNotes, setVersionNotes] = useState('');
  const [form] = Form.useForm();

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['/documents', page, q, category],
    queryFn: async () => (await api.get('/documents', { params: { page, pageSize: 20, q: q || undefined, category: category || undefined } })).data,
  });

  const { data: versions, refetch: refetchVersions } = useQuery({
    queryKey: ['/documents/versions', versionDoc && versionDoc.id],
    queryFn: async () => (await api.get(`/documents/${versionDoc.id}/versions`)).data.data,
    enabled: !!versionDoc,
  });

  const uploadDoc = async () => {
    const values = await form.validateFields();
    if (!file) return message.error(t('common.required'));
    const fd = new FormData();
    fd.append('file', file);
    Object.entries(values).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') fd.append(k, Array.isArray(v) ? JSON.stringify(v) : v);
    });
    setSaving(true);
    try {
      await api.post('/documents', fd);
      message.success(t('common.saved'));
      setOpen(false);
      setFile(null);
      form.resetFields();
      qc.invalidateQueries({ queryKey: ['/documents'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const uploadVersion = async () => {
    if (!versionFile) return message.error(t('common.required'));
    const fd = new FormData();
    fd.append('file', versionFile);
    if (versionNotes) fd.append('notes', versionNotes);
    try {
      await api.post(`/documents/${versionDoc.id}/versions`, fd);
      message.success(t('common.saved'));
      setVersionFile(null);
      setVersionNotes('');
      refetchVersions();
      qc.invalidateQueries({ queryKey: ['/documents'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
    return undefined;
  };

  const columns = [
    { title: t('f.title'), dataIndex: 'title' },
    { title: t('f.category'), dataIndex: 'category', render: (v) => <StatusTag value={v} /> },
    { title: t('f.confidentiality'), dataIndex: 'confidentiality', render: (v) => <StatusTag value={v} /> },
    { title: t('f.referenceNumber'), dataIndex: 'referenceNumber' },
    { title: t('f.projectId'), render: (_, r) => displayName(r.project, lang) },
    { title: t('f.currentVersion'), dataIndex: 'currentVersion', render: (v) => <Tag>v{v}</Tag> },
    { title: t('f.size'), dataIndex: 'size', render: fmtSize },
    { title: t('f.createdAt'), dataIndex: 'createdAt', render: fmtDateTime },
    {
      title: t('common.actions'),
      fixed: 'right',
      render: (_, r) => (
        <Space size={2}>
          <Tooltip title={t('common.download')}>
            <Button type="text" size="small" icon={<DownloadOutlined />} onClick={() => downloadFile(`/documents/${r.id}/download`, { filename: r.fileName })} />
          </Tooltip>
          <Tooltip title={t('wf.versions')}>
            <Button type="text" size="small" icon={<HistoryOutlined />} onClick={() => setVersionDoc(r)} />
          </Tooltip>
          {can('documents:delete') && (
            <Popconfirm title={t('common.deleteConfirm')} okButtonProps={{ danger: true }} onConfirm={async () => { await api.delete(`/documents/${r.id}`); qc.invalidateQueries({ queryKey: ['/documents'] }); }}>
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
        title={t('menu.documents')}
        extra={can('documents:create') && <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>{t('common.upload')}</Button>}
      />
      <Card>
        <div className="table-toolbar">
          <Input.Search allowClear placeholder={t('common.search')} style={{ width: 240 }} onSearch={(v) => { setQ(v); setPage(1); }} />
          <div style={{ width: 200 }}><EnumSelect enumKey="documentCategory" placeholder={t('f.category')} value={category} onChange={(v) => { setCategory(v); setPage(1); }} /></div>
          <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
        </div>
        <Table rowKey="id" size="middle" loading={isFetching} columns={columns} dataSource={data ? data.data : []} scroll={{ x: 'max-content' }} pagination={{ current: page, pageSize: 20, total: data ? data.meta.total : 0, onChange: setPage }} />
      </Card>

      <Drawer
        title={t('common.upload')}
        open={open}
        onClose={() => setOpen(false)}
        width={Math.min(window.innerWidth, 640)}
        extra={<Space><Button onClick={() => setOpen(false)}>{t('common.cancel')}</Button><Button type="primary" loading={saving} onClick={uploadDoc}>{t('common.save')}</Button></Space>}
      >
        <Form form={form} layout="vertical" initialValues={{ category: 'other', confidentiality: 'internal' }}>
          <Row gutter={12}>
            <Col span={24}><Form.Item name="title" label={t('f.title')} rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="category" label={t('f.category')}><EnumSelect enumKey="documentCategory" allowClear={false} /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="confidentiality" label={t('f.confidentiality')}><EnumSelect enumKey="confidentiality" allowClear={false} /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="referenceNumber" label={t('f.referenceNumber')}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="projectId" label={t('f.projectId')}><LookupSelect resource="projects" /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="sender" label={t('f.sender')}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="recipient" label={t('f.recipient')}><Input /></Form.Item></Col>
            <Col span={24}><Form.Item name="description" label={t('f.description')}><Input.TextArea rows={3} /></Form.Item></Col>
            <Col span={24}>
              <Upload beforeUpload={(f) => { setFile(f); return false; }} maxCount={1} fileList={file ? [file] : []} onRemove={() => setFile(null)}>
                <Button icon={<UploadOutlined />}>{t('f.file')}</Button>
              </Upload>
            </Col>
          </Row>
        </Form>
      </Drawer>

      <Modal open={!!versionDoc} title={`${t('wf.versions')} — ${versionDoc ? versionDoc.title : ''}`} onCancel={() => setVersionDoc(null)} footer={null} width={640}>
        {can('documents:update') && (
          <Card size="small" title={t('wf.newVersion')} style={{ marginBottom: 12 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Upload beforeUpload={(f) => { setVersionFile(f); return false; }} maxCount={1} fileList={versionFile ? [versionFile] : []} onRemove={() => setVersionFile(null)}>
                <Button icon={<UploadOutlined />}>{t('f.file')}</Button>
              </Upload>
              <Input placeholder={t('f.notes')} value={versionNotes} onChange={(e) => setVersionNotes(e.target.value)} />
              <Button type="primary" onClick={uploadVersion}>{t('common.upload')}</Button>
            </Space>
          </Card>
        )}
        <List
          size="small"
          dataSource={versions || []}
          renderItem={(v) => (
            <List.Item
              actions={[
                <Button key="dl" type="link" icon={<DownloadOutlined />} onClick={() => downloadFile(`/documents/${versionDoc.id}/download`, { params: { version: v.version }, filename: v.fileName })}>
                  {t('common.download')}
                </Button>,
              ]}
            >
              <List.Item.Meta title={`v${v.version} — ${v.fileName}`} description={`${fmtSize(v.size)} | ${fmtDateTime(v.createdAt)} ${v.notes ? `| ${v.notes}` : ''}`} />
            </List.Item>
          )}
        />
      </Modal>
    </>
  );
}
