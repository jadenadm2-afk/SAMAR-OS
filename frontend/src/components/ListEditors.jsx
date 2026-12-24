import { Button, Form, Input, InputNumber, Space, Table, DatePicker, Checkbox } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { fmtMoney } from '../services/format';
import LookupSelect from './LookupSelect';

/** Editor for PR/PO line items stored as JSON: [{description, quantity, unit, unitPrice, inventoryItemId}] */
export function ItemsEditor({ name = 'items', required = false }) {
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const items = Form.useWatch(name, form) || [];
  const total = items.reduce((s, i) => s + (Number(i && i.quantity) || 0) * (Number(i && i.unitPrice) || 0), 0);
  const rules = required
    ? [{ validator: async (_, list) => (!Array.isArray(list) || list.length < 1 ? Promise.reject(new Error(t('common.required'))) : undefined) }]
    : undefined;
  return (
    <Form.List name={name} rules={rules}>
      {(fields, { add, remove }, { errors }) => (
        <div style={{ width: '100%' }}>
          {fields.map(({ key, name: idx, ...rest }) => (
            <Space key={key} align="start" wrap style={{ display: 'flex', marginBottom: 6 }}>
              <Form.Item {...rest} name={[idx, 'description']} rules={[{ required: true, message: t('common.required') }]} style={{ marginBottom: 0, minWidth: 220 }}>
                <Input placeholder={t('f.description')} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'quantity']} rules={[{ required: true, message: t('common.required') }]} style={{ marginBottom: 0 }}>
                <InputNumber min={0.01} placeholder={t('f.quantity')} style={{ width: 100 }} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'unit']} style={{ marginBottom: 0 }}>
                <Input placeholder={t('f.unit')} style={{ width: 90 }} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'unitPrice']} style={{ marginBottom: 0 }}>
                <InputNumber min={0} placeholder={t('f.unitPrice')} style={{ width: 120 }} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'inventoryItemId']} style={{ marginBottom: 0, minWidth: 180 }}>
                <LookupSelect resource="inventory-items" placeholder={t('f.itemId')} />
              </Form.Item>
              <Button icon={<DeleteOutlined />} danger onClick={() => remove(idx)} />
            </Space>
          ))}
          <Space style={{ justifyContent: 'space-between', width: '100%' }}>
            <Button icon={<PlusOutlined />} onClick={() => add({ quantity: 1, unit: 'unit', unitPrice: 0 })}>
              {t('common.addRow')}
            </Button>
            <strong>
              {t('common.total')}: {fmtMoney(total)}
            </strong>
          </Space>
          <Form.ErrorList errors={errors} />
        </div>
      )}
    </Form.List>
  );
}

export function ItemsView({ items, currency }) {
  const { t } = useTranslation();
  return (
    <Table
      size="small"
      pagination={false}
      rowKey={(r, i) => i}
      dataSource={items || []}
      columns={[
        { title: t('f.description'), dataIndex: 'description' },
        { title: t('f.quantity'), dataIndex: 'quantity' },
        { title: t('f.unit'), dataIndex: 'unit' },
        { title: t('f.unitPrice'), dataIndex: 'unitPrice', render: (v) => fmtMoney(v) },
        { title: t('f.lineTotal'), render: (_, r) => fmtMoney((r.quantity || 0) * (r.unitPrice || 0), currency) },
      ]}
    />
  );
}

/** Editor for agreement reporting schedule [{title, dueDate, submitted}] */
export function ScheduleEditor({ name = 'reportingSchedule', required = false }) {
  const { t } = useTranslation();
  const rules = required
    ? [{ validator: async (_, list) => (!Array.isArray(list) || list.length < 1 ? Promise.reject(new Error(t('common.required'))) : undefined) }]
    : undefined;
  return (
    <Form.List name={name} rules={rules}>
      {(fields, { add, remove }, { errors }) => (
        <div style={{ width: '100%' }}>
          {fields.map(({ key, name: idx, ...rest }) => (
            <Space key={key} align="start" wrap style={{ display: 'flex', marginBottom: 6 }}>
              <Form.Item {...rest} name={[idx, 'title']} rules={[{ required: true, message: t('common.required') }]} style={{ marginBottom: 0, minWidth: 220 }}>
                <Input placeholder={t('f.title')} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'dueDate']} rules={[{ required: true, message: t('common.required') }]} style={{ marginBottom: 0 }}>
                <DatePicker placeholder={t('f.dueDate')} />
              </Form.Item>
              <Form.Item {...rest} name={[idx, 'submitted']} valuePropName="checked" style={{ marginBottom: 0 }}>
                <Checkbox>{t('f.submitted')}</Checkbox>
              </Form.Item>
              <Button icon={<DeleteOutlined />} danger onClick={() => remove(idx)} />
            </Space>
          ))}
          <Button icon={<PlusOutlined />} onClick={() => add({ submitted: false })}>
            {t('common.addRow')}
          </Button>
          <Form.ErrorList errors={errors} />
        </div>
      )}
    </Form.List>
  );
}
