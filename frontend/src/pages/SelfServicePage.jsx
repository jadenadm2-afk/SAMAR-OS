import { useState } from 'react';
import { Alert, App, Button, Card, Col, DatePicker, Descriptions, Form, Input, Modal, Row, Space, Table } from 'antd';
import { ClockCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api, { errorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import { EnumSelect, StatusTag } from '../components/EnumSelect';
import { displayName } from '../i18n';
import { fmtDate, fmtDateTime } from '../services/format';

export default function SelfServicePage() {
  const { t, i18n } = useTranslation();
  const { message } = App.useApp();
  const qc = useQueryClient();
  const lang = i18n.language;
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: profile, isLoading } = useQuery({ queryKey: ['/self/profile'], queryFn: async () => (await api.get('/self/profile')).data.data });
  const { data: leaves } = useQuery({ queryKey: ['/self/leaves'], queryFn: async () => (await api.get('/self/leave-requests')).data.data, enabled: !!profile });
  const { data: attendance } = useQuery({ queryKey: ['/self/attendance'], queryFn: async () => (await api.get('/self/attendance')).data.data, enabled: !!profile });

  const punch = async (action) => {
    try {
      await api.post(`/self/attendance/${action}`);
      message.success(t('common.done'));
      qc.invalidateQueries({ queryKey: ['/self/attendance'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  const submitLeave = async () => {
    const v = await form.validateFields();
    try {
      await api.post('/self/leave-requests', {
        type: v.type,
        startDate: v.dates[0].format('YYYY-MM-DD'),
        endDate: v.dates[1].format('YYYY-MM-DD'),
        reason: v.reason,
      });
      message.success(t('common.saved'));
      setLeaveOpen(false);
      form.resetFields();
      qc.invalidateQueries({ queryKey: ['/self/leaves'] });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  if (!isLoading && !profile) {
    return (
      <>
        <PageHeader title={t('menu.selfService')} />
        <Alert type="info" showIcon message={t('pages.noEmployeeLink')} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={t('menu.selfService')}
        extra={
          profile && (
            <Space>
              <Button icon={<ClockCircleOutlined />} onClick={() => punch('check-in')}>{t('wf.checkIn')}</Button>
              <Button icon={<ClockCircleOutlined />} onClick={() => punch('check-out')}>{t('wf.checkOut')}</Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setLeaveOpen(true)}>{t('wf.requestLeave')}</Button>
            </Space>
          )
        }
      />
      {profile && (
        <Row gutter={[16, 16]}>
          <Col span={24}>
            <Card title={t('pages.profileInfo')} size="small">
              <Descriptions bordered size="small" column={{ xs: 1, md: 3 }}>
                <Descriptions.Item label={t('f.employeeNumber')}>{profile.employeeNumber}</Descriptions.Item>
                <Descriptions.Item label={t('f.fullName')}>{lang === 'en' ? profile.fullNameEn || profile.fullNameAr : profile.fullNameAr}</Descriptions.Item>
                <Descriptions.Item label={t('f.jobTitle')}>{profile.jobTitle || '—'}</Descriptions.Item>
                <Descriptions.Item label={t('f.departmentId')}>{displayName(profile.department, lang)}</Descriptions.Item>
                <Descriptions.Item label={t('f.officeId')}>{displayName(profile.office, lang)}</Descriptions.Item>
                <Descriptions.Item label={t('pages.leaveBalance')}>{profile.leaveSummary ? `${profile.leaveSummary.usedAnnual}` : '0'}</Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            <Card title={t('menu.leaveRequests')} size="small">
              <Table
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={leaves || []}
                columns={[
                  { title: t('f.type'), dataIndex: 'type', render: (v) => <StatusTag value={v} /> },
                  { title: t('f.startDate'), dataIndex: 'startDate', render: fmtDate },
                  { title: t('f.endDate'), dataIndex: 'endDate', render: fmtDate },
                  { title: t('f.days'), dataIndex: 'days' },
                  { title: t('f.status'), dataIndex: 'status', render: (v) => <StatusTag value={v} /> },
                ]}
              />
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card title={t('menu.attendance')} size="small">
              <Table
                rowKey="id"
                size="small"
                pagination={{ pageSize: 10 }}
                dataSource={attendance || []}
                columns={[
                  { title: t('f.date'), dataIndex: 'date', render: fmtDate },
                  { title: t('f.checkIn'), dataIndex: 'checkIn', render: fmtDateTime },
                  { title: t('f.checkOut'), dataIndex: 'checkOut', render: fmtDateTime },
                  { title: t('f.status'), dataIndex: 'status', render: (v) => <StatusTag value={v} /> },
                ]}
              />
            </Card>
          </Col>
        </Row>
      )}
      <Modal open={leaveOpen} title={t('wf.requestLeave')} onCancel={() => setLeaveOpen(false)} onOk={submitLeave}>
        <Form form={form} layout="vertical" initialValues={{ type: 'annual' }}>
          <Form.Item name="type" label={t('f.type')} rules={[{ required: true }]}><EnumSelect enumKey="leaveType" allowClear={false} /></Form.Item>
          <Form.Item name="dates" label={t('common.period')} rules={[{ required: true }]}><DatePicker.RangePicker style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="reason" label={t('f.reason')}><Input.TextArea rows={3} /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}
