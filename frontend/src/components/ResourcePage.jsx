import { useEffect, useMemo, useState } from 'react';
import { App, Button, Card, Col, DatePicker, Descriptions, Drawer, Dropdown, Form, Input, Modal, Popconfirm, Row, Space, Table, Tooltip, Typography } from 'antd';
import { DeleteOutlined, DownloadOutlined, EditOutlined, EyeOutlined, FileExcelOutlined, FilePdfOutlined, MoreOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import api, { downloadFile, errorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { tEnum } from '../i18n';
import { printTable } from '../services/print';
import { FieldInput, renderValue, toFormValues, fromFormValues, exportKey, aliasOf } from './fields';
import LookupSelect from './LookupSelect';
import { EnumSelect } from './EnumSelect';
import PageHeader from './PageHeader';

const { RangePicker } = DatePicker;

/**
 * Generic, configuration-driven CRUD page (list + filters + create/edit drawer +
 * detail drawer + workflow actions + Excel/PDF export), enforcing permissions in the UI.
 * The backend enforces the same permissions independently.
 */
export default function ResourcePage({ config, fixedParams, embedded, title: titleOverride }) {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const { can } = useAuth();
  const qc = useQueryClient();
  const lang = i18n.language;
  const mod = config.module;
  const perms = {
    view: can(config.perms?.view || `${mod}:view`),
    create: !config.readOnly && can(config.perms?.create || `${mod}:create`),
    update: !config.readOnly && can(config.perms?.update || `${mod}:update`),
    delete: !config.readOnly && !config.noDelete && can(config.perms?.delete || `${mod}:delete`),
    export: !config.noExport && can(config.perms?.export || `${mod}:export`),
  };

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({});
  const [range, setRange] = useState(null);
  const [sort, setSort] = useState({});
  const [editing, setEditing] = useState(null); // null | {} (create) | record
  const [viewing, setViewing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const formFields = config.fields.filter((f) => f.form !== false && (!f.perm || can(f.perm)));
  const listFields = config.fields.filter((f) => f.list && (!f.perm || can(f.perm)));
  const filterFields = config.fields.filter((f) => f.filter);

  const params = useMemo(() => {
    const p = { page, pageSize, q: q || undefined, ...(fixedParams || {}) };
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') p[k] = Array.isArray(v) ? v.join(',') : v;
    });
    if (range && range[0]) p.dateFrom = range[0].format('YYYY-MM-DD');
    if (range && range[1]) p.dateTo = range[1].format('YYYY-MM-DD');
    if (sort.field) {
      p.sort = sort.field;
      p.order = sort.order === 'descend' ? 'desc' : 'asc';
    }
    return p;
  }, [page, pageSize, q, filters, range, sort, fixedParams]);

  const queryKey = [config.endpoint, params];
  const { data, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: async () => (await api.get(config.endpoint, { params })).data,
    enabled: perms.view,
    placeholderData: (prev) => prev,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: [config.endpoint] });

  /* ------------------------------ CRUD ------------------------------ */
  const openCreate = () => {
    setEditing({});
  };
  const openEdit = (record) => {
    setEditing(record);
  };

  useEffect(() => {
    if (!editing) return;
    form.resetFields();
    if (editing.id) {
      form.setFieldsValue(toFormValues(formFields, editing));
    } else {
      const defaults = toFormValues(formFields, null);
      if (fixedParams) {
        Object.entries(fixedParams).forEach(([k, v]) => {
          if (formFields.some((f) => f.name === k)) defaults[k] = v;
        });
      }
      form.setFieldsValue(defaults);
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
    const isEdit = editing && editing.id;
    const payload = fromFormValues(formFields, values, isEdit);
    setSaving(true);
    try {
      if (config.onSave) await config.onSave(payload, editing, { api, form });
      else if (isEdit) await api.put(`${config.endpoint}/${editing.id}`, payload);
      else await api.post(config.endpoint, payload);
      message.success(t('common.saved'));
      setEditing(null);
      invalidate();
    } catch (e) {
      message.error(errorMessage(e, t));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record) => {
    try {
      await api.delete(`${config.endpoint}/${record.id}`);
      message.success(t('common.deleted'));
      setViewing(null);
      invalidate();
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  /* --------------------------- workflow actions --------------------------- */
  const runAction = async (action, record, body = {}) => {
    try {
      const res = await api.post(`${config.endpoint}/${record.id}/${action.key}`, body);
      message.success(t('common.done'));
      invalidate();
      if (viewing && viewing.id === record.id) setViewing(res.data.data || null);
    } catch (e) {
      const code = e.response?.data?.error?.code;
      if (code === 'OVER_BUDGET') {
        modal.confirm({
          title: t('wf.overBudget'),
          okButtonProps: { danger: true },
          onOk: () => runAction(action, record, { ...body, allowOverBudget: true }),
        });
        return;
      }
      message.error(errorMessage(e, t));
    }
  };

  const [actionModal, setActionModal] = useState(null);
  const [actionForm] = Form.useForm();
  const triggerAction = (action, record) => {
    if (action.onClick) return action.onClick(record, { refresh: invalidate, api, message, modal });
    if (action.input || action.fields) {
      actionForm.resetFields();
      if (action.initial) actionForm.setFieldsValue(action.initial(record));
      setActionModal({ action, record });
      return undefined;
    }
    if (action.confirm === false) return runAction(action, record);
    modal.confirm({
      title: `${t(action.label || `wf.${action.key}`)}؟`,
      content: action.sod ? <Typography.Text type="secondary">{t('wf.sodNote')}</Typography.Text> : null,
      okButtonProps: { danger: !!action.danger },
      onOk: () => runAction(action, record),
    });
    return undefined;
  };
  const submitActionModal = async () => {
    let values;
    try {
      values = await actionForm.validateFields();
    } catch {
      return;
    }
    const { action, record } = actionModal;
    let body = values;
    if (action.fields) body = fromFormValues(action.fields, values, false);
    if (action.transform) body = action.transform(body, record);
    await runAction(action, record, body);
    setActionModal(null);
  };

  const visibleActions = (record) =>
    (config.actions || []).filter((a) => (!a.perm || can(a.perm)) && (!a.when || a.when(record)));

  /* ------------------------------- export ------------------------------- */
  const exportColumns = () =>
    listFields.concat(config.fields.filter((f) => f.exportOnly)).map((f) => ({
      key: exportKey(f, lang),
      title: t(f.label || `f.${f.name}`),
      map: f.type === 'enum' ? Object.fromEntries(((config.enumsCache || {})[f.enum] || []).map((v) => [v, tEnum(t, v)])) : undefined,
      field: f,
    }));
  const { enums } = useAuth();
  const doExcel = async () => {
    const cols = exportColumns().map((c) => ({
      key: c.key,
      title: c.title,
      map: c.field.type === 'enum' ? Object.fromEntries((enums[c.field.enum] || []).map((v) => [v, tEnum(t, v)])) : undefined,
    }));
    try {
      await downloadFile(`${config.endpoint}/export`, {
        params: { ...params, page: undefined, pageSize: undefined, format: 'xlsx', lang, title: titleText, columns: JSON.stringify(cols) },
      });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };
  const doPdf = async () => {
    try {
      const res = await api.get(`${config.endpoint}/export`, { params: { ...params, page: undefined, pageSize: undefined, format: 'json' } });
      const cols = exportColumns().map((c) => ({
        key: c.field.type === 'lookup' ? aliasOf(c.field) : c.key,
        title: c.title,
        enum: c.field.type === 'enum',
        format: c.field.type === 'lookup' ? (v) => (v ? v.fullName || (lang === 'en' ? v.nameEn || v.name || v.nameAr : v.nameAr || v.name) || v.title || v.reference || v.code || v.fullNameAr : '—') : undefined,
      }));
      printTable({ title: titleText, columns: cols, rows: res.data.data, lang, t });
    } catch (e) {
      message.error(errorMessage(e, t));
    }
  };

  /* ------------------------------- columns ------------------------------- */
  const titleText = titleOverride || t(config.title);
  const columns = listFields.map((f) => ({
    title: t(f.label || `f.${f.name}`),
    dataIndex: f.name,
    key: f.name,
    sorter: f.sortable !== false && !['lookup', 'lookupMulti', 'items', 'enumMulti', 'tags', 'schedule'].includes(f.type),
    render: (_, record) => renderValue(f, record, t, lang),
    width: f.width,
    ellipsis: f.type === 'textarea',
  }));
  columns.push({
    title: t('common.actions'),
    key: '__actions',
    fixed: 'right',
    width: 130,
    render: (_, record) => {
      const acts = visibleActions(record);
      const locked = config.isLocked && config.isLocked(record);
      const items = [
        ...acts.map((a) => ({ key: a.key, label: t(a.label || `wf.${a.key}`), danger: a.danger, onClick: () => triggerAction(a, record) })),
      ];
      return (
        <Space size={2}>
          <Tooltip title={t('common.view')}>
            <Button type="text" size="small" icon={<EyeOutlined />} onClick={() => setViewing(record)} />
          </Tooltip>
          {perms.update && !locked && (
            <Tooltip title={t('common.edit')}>
              <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(record)} />
            </Tooltip>
          )}
          {items.length > 0 && (
            <Dropdown menu={{ items }} trigger={['click']}>
              <Button type="text" size="small" icon={<MoreOutlined />} />
            </Dropdown>
          )}
        </Space>
      );
    },
  });

  /* ------------------------------- render ------------------------------- */
  const exportMenu = {
    items: [
      { key: 'xlsx', icon: <FileExcelOutlined />, label: t('common.exportExcel'), onClick: doExcel },
      { key: 'pdf', icon: <FilePdfOutlined />, label: t('common.exportPdf'), onClick: doPdf },
    ],
  };

  const toolbar = (
    <div className="table-toolbar">
      <Input.Search allowClear placeholder={t('common.search')} style={{ width: 240 }} onSearch={(v) => { setQ(v); setPage(1); }} />
      {filterFields.map((f) =>
        f.type === 'lookup' ? (
          <div key={f.name} style={{ width: 200 }}>
            <LookupSelect resource={f.lookup} placeholder={t(f.label || `f.${f.name}`)} value={filters[f.name]} onChange={(v) => { setFilters((s) => ({ ...s, [f.name]: v })); setPage(1); }} />
          </div>
        ) : f.type === 'boolean' ? (
          <div key={f.name} style={{ width: 150 }}>
            <EnumSelect enumKey="__bool" placeholder={t(f.label || `f.${f.name}`)} value={filters[f.name]} onChange={(v) => setFilters((s) => ({ ...s, [f.name]: v }))} />
          </div>
        ) : (
          <div key={f.name} style={{ width: 170 }}>
            <EnumSelect enumKey={f.enum} placeholder={t(f.label || `f.${f.name}`)} value={filters[f.name]} onChange={(v) => { setFilters((s) => ({ ...s, [f.name]: v })); setPage(1); }} />
          </div>
        )
      )}
      {config.dateFilter && <RangePicker value={range} onChange={(v) => { setRange(v); setPage(1); }} placeholder={[t('common.dateFrom'), t('common.dateTo')]} />}
      <Button icon={<ReloadOutlined />} onClick={() => refetch()} />
    </div>
  );

  const content = (
    <>
      {toolbar}
      <Table
        rowKey="id"
        size="middle"
        loading={isFetching}
        columns={columns}
        dataSource={data ? data.data : []}
        scroll={{ x: 'max-content' }}
        onChange={(pg, _f, sorter) => {
          setPage(pg.current);
          setPageSize(pg.pageSize);
          setSort(sorter && sorter.order ? { field: sorter.field, order: sorter.order } : {});
        }}
        pagination={{
          current: page,
          pageSize,
          total: data ? data.meta.total : 0,
          showSizeChanger: true,
          showTotal: (total) => `${t('common.total')}: ${total}`,
        }}
        rowClassName={(r) => (config.rowClass ? config.rowClass(r) : '')}
      />
    </>
  );

  const headerExtra = (
    <Space wrap>
      {config.headerExtra && config.headerExtra({ refresh: invalidate })}
      {perms.export && (
        <Dropdown menu={exportMenu}>
          <Button icon={<DownloadOutlined />}>{t('common.export')}</Button>
        </Dropdown>
      )}
      {perms.create && !config.noCreate && (
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {t('common.add')}
        </Button>
      )}
    </Space>
  );

  return (
    <>
      {embedded ? (
        <Card size="small" title={titleText} extra={headerExtra}>
          {content}
        </Card>
      ) : (
        <>
          <PageHeader title={titleText} extra={headerExtra} />
          {config.banner}
          <Card>{content}</Card>
        </>
      )}

      {/* Create / edit drawer */}
      <Drawer
        title={editing && editing.id ? `${t('common.edit')} — ${titleText}` : `${t('common.add')} — ${titleText}`}
        open={!!editing}
        onClose={() => setEditing(null)}
        width={Math.min(window.innerWidth, config.formWidth || 760)}
        destroyOnClose
        extra={
          <Space>
            <Button onClick={() => setEditing(null)}>{t('common.cancel')}</Button>
            <Button type="primary" loading={saving} onClick={save}>
              {t('common.save')}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" requiredMark>
          <Row gutter={12}>
            {formFields.map((f) => {
              if (f.showIf && !f.showIf(form.getFieldsValue(true))) return null;
              const isList = ['items', 'schedule'].includes(f.type);
              const full = isList || f.type === 'textarea' || f.span === 24;
              return (
                <Col key={f.name} xs={24} md={full ? 24 : f.span || 12}>
                  {isList ? (
                    <Form.Item label={t(f.label || `f.${f.name}`)} required={!!f.required} extra={f.help ? t(f.help) : undefined}>
                      <FieldInput field={f} form={form} disabled={editing && editing.id && f.createOnly} />
                    </Form.Item>
                  ) : (
                    <Form.Item
                      name={f.name}
                      label={t(f.label || `f.${f.name}`)}
                      valuePropName={f.type === 'boolean' ? 'checked' : 'value'}
                      rules={[
                        ...(f.required ? [{ required: true, message: t('common.required') }] : []),
                        ...(f.type === 'email' ? [{ type: 'email' }] : []),
                        ...(f.rules || []),
                      ]}
                      extra={f.help ? t(f.help) : undefined}
                    >
                      <FieldInput field={f} form={form} disabled={editing && editing.id && f.createOnly} />
                    </Form.Item>
                  )}
                </Col>
              );
            })}
          </Row>
          {config.formExtra && config.formExtra({ form, editing })}
        </Form>
      </Drawer>

      {/* Details drawer */}
      <Drawer
        title={`${t('common.details')} — ${titleText}`}
        open={!!viewing}
        onClose={() => setViewing(null)}
        width={Math.min(window.innerWidth, config.detailWidth || 820)}
        destroyOnClose
        extra={
          viewing && (
            <Space wrap>
              {visibleActions(viewing).map((a) => (
                <Button key={a.key} danger={a.danger} type={a.primary ? 'primary' : 'default'} onClick={() => triggerAction(a, viewing)}>
                  {t(a.label || `wf.${a.key}`)}
                </Button>
              ))}
              {perms.update && !(config.isLocked && config.isLocked(viewing)) && (
                <Button icon={<EditOutlined />} onClick={() => { openEdit(viewing); setViewing(null); }}>
                  {t('common.edit')}
                </Button>
              )}
              {perms.delete && !(config.isLocked && config.isLocked(viewing)) && (
                <Popconfirm title={t('common.deleteConfirm')} okText={t('common.yesDelete')} okButtonProps={{ danger: true }} onConfirm={() => remove(viewing)}>
                  <Button danger icon={<DeleteOutlined />} />
                </Popconfirm>
              )}
            </Space>
          )
        }
      >
        {viewing && <DetailView config={config} record={viewing} lang={lang} t={t} can={can} />}
      </Drawer>

      {/* Workflow action modal */}
      <Modal
        open={!!actionModal}
        title={actionModal ? t(actionModal.action.label || `wf.${actionModal.action.key}`) : ''}
        onCancel={() => setActionModal(null)}
        onOk={submitActionModal}
        okButtonProps={{ danger: actionModal && actionModal.action.danger }}
        destroyOnClose
        width={actionModal && actionModal.action.width}
      >
        {actionModal && (
          <Form form={actionForm} layout="vertical">
            {actionModal.action.input === 'reason' && (
              <Form.Item name="reason" label={t('common.reason')} rules={[{ required: true, min: 3, message: t('common.required') }]}>
                <Input.TextArea rows={3} />
              </Form.Item>
            )}
            {actionModal.action.input === 'note' && (
              <Form.Item name="note" label={t('common.note')}>
                <Input.TextArea rows={3} />
              </Form.Item>
            )}
            {(actionModal.action.fields || []).map((f) => (
              <Form.Item key={f.name} name={f.name} label={t(f.label || `f.${f.name}`)} valuePropName={f.type === 'boolean' ? 'checked' : 'value'} rules={f.required ? [{ required: true, message: t('common.required') }] : []}>
                <FieldInput field={f} form={actionForm} />
              </Form.Item>
            ))}
            {actionModal.action.render && actionModal.action.render(actionModal.record, actionForm)}
          </Form>
        )}
      </Modal>
    </>
  );
}

function DetailView({ config, record, lang, t, can }) {
  const fields = config.fields.filter((f) => f.detail !== false && (!f.perm || can(f.perm)));
  const extraInfo = (config.detailFields || []).filter((f) => !f.perm || can(f.perm));
  return (
    <>
      <Descriptions bordered size="small" column={{ xs: 1, sm: 1, md: 2 }}>
        {[...fields, ...extraInfo].map((f) => (
          <Descriptions.Item key={f.name} label={t(f.label || `f.${f.name}`)} span={['textarea', 'items', 'schedule'].includes(f.type) ? 2 : 1}>
            {f.type === 'items' && config.renderItems ? config.renderItems(record) : renderValue(f, record, t, lang)}
          </Descriptions.Item>
        ))}
        <Descriptions.Item label={t('f.createdAt')}>{record.createdAt ? dayjs(record.createdAt).format('YYYY-MM-DD HH:mm') : '—'}</Descriptions.Item>
      </Descriptions>
      {config.detailExtra && <div style={{ marginTop: 16 }}>{config.detailExtra(record)}</div>}
    </>
  );
}
