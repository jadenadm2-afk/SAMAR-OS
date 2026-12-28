import { useEffect } from 'react';
import { Button, Form, Input, InputNumber, Modal, Select, Space, Switch, message } from 'antd';
import { CameraOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import LookupSelect from './LookupSelect';
import { EmployeePhoto } from './EmployeePhoto';

const TYPES = ['general_assembly', 'board', 'executive', 'directorate', 'unit'];

/** Add / edit an organizational unit (name, type, parent, manager, office, order). */
export default function UnitFormModal({ open, unit, defaults, onClose, onPhoto }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const isEdit = !!(unit && unit.id);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(isEdit
      ? {
        code: unit.code, nameAr: unit.nameAr, nameEn: unit.nameEn, type: unit.type, parentId: unit.parentId || null,
        managerEmployeeId: unit.manager ? unit.manager.id : null, officeId: unit.office ? unit.office.id : null,
        sortOrder: unit.sortOrder || 0, isActive: unit.isActive !== false, description: unit.description,
      }
      : { type: 'unit', sortOrder: 0, isActive: true, ...(defaults || {}) });
  }, [open, unit]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: async (v) => {
      const body = { ...v, parentId: v.parentId || null, managerEmployeeId: v.managerEmployeeId || null, officeId: v.officeId || null };
      return isEdit ? api.put(`/organization/units/${unit.id}`, body) : api.post('/organization/units', body);
    },
    onSuccess: () => {
      message.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: ['org-chart'] });
      onClose(true);
    },
    onError: (e) => message.error((e.response && e.response.data && e.response.data.message) || t('common.error')),
  });
  const remove = useMutation({
    mutationFn: async () => api.delete(`/organization/units/${unit.id}`),
    onSuccess: () => { message.success(t('common.deleted')); qc.invalidateQueries({ queryKey: ['org-chart'] }); onClose(true); },
    onError: (e) => message.error((e.response && e.response.data && e.response.data.message) || t('common.error')),
  });

  const watchedManager = Form.useWatch('managerEmployeeId', form);
  const mgrIsCurrent = isEdit && unit.manager && unit.manager.id === watchedManager;

  return (
    <Modal open={open} onCancel={() => onClose(false)} width={640} destroyOnClose maskClosable={false}
      title={isEdit ? t('orgchart.editUnit') : t('orgchart.addUnit')}
      footer={[
        isEdit && can('organization:delete') && (
          <Button key="d" danger loading={remove.isPending}
            onClick={() => Modal.confirm({ title: t('common.deleteConfirm'), okText: t('common.yesDelete'), okButtonProps: { danger: true }, onOk: () => remove.mutateAsync() })}>
            {t('common.delete')}
          </Button>
        ),
        <Button key="c" onClick={() => onClose(false)}>{t('common.cancel')}</Button>,
        <Button key="s" type="primary" loading={save.isPending} onClick={async () => save.mutate(await form.validateFields())}>{t('common.save')}</Button>,
      ]}>
      <Form form={form} layout="vertical">
        <Space align="start" wrap style={{ width: '100%' }}>
          <Form.Item name="nameAr" label="الاسم بالعربية" rules={[{ required: true }]}><Input style={{ width: 250 }} /></Form.Item>
          <Form.Item name="nameEn" label="Name (English)" rules={[{ required: true }]}><Input dir="ltr" style={{ width: 250 }} /></Form.Item>
        </Space>
        <Space align="start" wrap>
          <Form.Item name="code" label={t('orgchart.code')}><Input dir="ltr" style={{ width: 120 }} /></Form.Item>
          <Form.Item name="type" label={t('orgchart.unitType')} rules={[{ required: true }]}>
            <Select style={{ width: 220 }} options={TYPES.map((x) => ({ value: x, label: t(`ev.${x}`, { defaultValue: x }) }))} />
          </Form.Item>
          <Form.Item name="sortOrder" label={t('orgchart.sortOrder')}><InputNumber min={0} style={{ width: 110 }} /></Form.Item>
          <Form.Item name="isActive" label={t('orgchart.active')} valuePropName="checked"><Switch /></Form.Item>
        </Space>
        <Form.Item name="parentId" label={t('orgchart.parent')}>
          <LookupSelect resource="org-units" />
        </Form.Item>
        <Form.Item label={t('orgchart.manager')}>
          <Space align="center" style={{ width: '100%' }}>
            {mgrIsCurrent && <EmployeePhoto employee={unit.manager} size={40} />}
            <Form.Item name="managerEmployeeId" noStyle><LookupSelect resource="employees" style={{ width: 360 }} /></Form.Item>
            {mgrIsCurrent && can('hr:update') && (
              <Button icon={<CameraOutlined />} onClick={() => onPhoto && onPhoto(unit.manager)}>{t('orgchart.photo')}</Button>
            )}
          </Space>
        </Form.Item>
        <Form.Item name="officeId" label={t('orgchart.office')}><LookupSelect resource="offices" /></Form.Item>
        <Form.Item name="description" label={t('orgchart.description')}><Input.TextArea rows={2} /></Form.Item>
      </Form>
    </Modal>
  );
}
