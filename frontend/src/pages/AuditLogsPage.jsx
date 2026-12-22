import { useState } from 'react';
import { Button, Card, Input, Space, Table, Tag } from 'antd';
import { FileExcelOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { downloadFile } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { fmtDateTime } from '../services/format';

export default function AuditLogsPage() {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['/audit-logs', page, entity, action],
    queryFn: async () => (await api.get('/audit-logs', { params: { page, pageSize: 50, entity: entity || undefined, action: action || undefined } })).data,
  });

  const columns = [
    { title: t('f.createdAt'), dataIndex: 'createdAt', render: fmtDateTime, width: 155 },
    { title: t('f.user'), render: (_, r) => (r.user ? r.user.fullName : '—') },
    { title: t('f.action'), dataIndex: 'action', render: (v) => <Tag color="green">{v}</Tag> },
    { title: t('f.entity'), dataIndex: 'entity' },
    { title: t('f.entityId'), dataIndex: 'entityId', ellipsis: true },
    { title: t('f.ip'), dataIndex: 'ip', render: (v) => <span dir="ltr">{v || '—'}</span> },
    { title: t('f.changes'), dataIndex: 'changes', render: (v) => (v ? <code style={{ fontSize: 11 }}>{JSON.stringify(v).slice(0, 140)}</code> : '—') },
  ];

  return (
    <>
      <PageHeader
        title={t('menu.audit')}
        extra={can('audit:export') && <Button icon={<FileExcelOutlined />} onClick={() => downloadFile('/audit-logs/export', { params: { lang: i18n.language } })}>{t('common.exportExcel')}</Button>}
      />
      <Card>
        <Space className="table-toolbar" wrap>
          <Input placeholder={t('f.entity')} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }} style={{ width: 180 }} allowClear />
          <Input placeholder={t('f.action')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} style={{ width: 180 }} allowClear />
          <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
        </Space>
        <Table rowKey="id" size="small" loading={isFetching} columns={columns} dataSource={data ? data.data : []} scroll={{ x: 'max-content' }} pagination={{ current: page, pageSize: 50, total: data ? data.meta.total : 0, onChange: setPage }} />
      </Card>
    </>
  );
}
