import { useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Drawer, Empty, Input, List, Segmented, Space, Spin, Tag, Tooltip, Typography, message } from 'antd';
import {
  CameraOutlined, DownloadOutlined, MinusOutlined, PlusOutlined, PrinterOutlined, ExpandAltOutlined, ShrinkOutlined,
  ApartmentOutlined, ColumnWidthOutlined, ReloadOutlined, EditOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import LookupSelect from '../components/LookupSelect';
import { EmployeePhoto, PhotoUploadModal } from '../components/EmployeePhoto';
import StructureView from '../components/StructureView';
import UnitFormModal from '../components/UnitFormModal';

const TYPE_COLOR = { board: '#7a4b00', executive: '#1e5631', directorate: '#2f6f3e', unit: '#4e8b3a' };

const norm = (s) => String(s || '').toLowerCase();

/** Walk the tree and compute which nodes match the query, plus their ancestors. */
function computeMatches(root, q) {
  const hits = new Set();
  const ancestors = new Set();
  if (!q) return { hits, ancestors };
  const needle = norm(q);
  const walk = (n, path) => {
    const own = [n.nameAr, n.nameEn, n.code, n.manager && n.manager.fullNameAr, n.manager && n.manager.fullNameEn,
      ...n.employees.flatMap((e) => [e.fullNameAr, e.fullNameEn, e.jobTitle, e.employeeNumber])]
      .some((v) => norm(v).includes(needle));
    if (own) { hits.add(n.id); path.forEach((p) => ancestors.add(p)); }
    n.children.forEach((c) => walk(c, [...path, n.id]));
  };
  walk(root, []);
  return { hits, ancestors };
}

function allIds(n, acc = []) {
  acc.push(n.id);
  n.children.forEach((c) => allIds(c, acc));
  return acc;
}

function UnitCard({ node, lang, onOpen, onToggle, collapsed, hit, canToggle }) {
  const { t } = useTranslation();
  const name = lang === 'en' ? node.nameEn || node.nameAr : node.nameAr;
  const mgr = node.manager;
  const mgrName = mgr ? (lang === 'en' ? mgr.fullNameEn || mgr.fullNameAr : mgr.fullNameAr) : null;
  return (
    <div className={`oc-card${hit ? ' oc-hit' : ''}`} data-unit={node.id}>
      <div className="oc-card-head" style={{ background: TYPE_COLOR[node.type] || TYPE_COLOR.unit }} onClick={() => onOpen(node)}>
        <span className="oc-card-title">{name}</span>
        <Tag color="gold" style={{ margin: 0 }}>{t(`ev.${node.type}`, { defaultValue: node.type })}</Tag>
      </div>
      <div className="oc-card-body" onClick={() => onOpen(node)}>
        {mgr ? (
          <div className="oc-mgr">
            <EmployeePhoto employee={mgr} size={44} />
            <div style={{ minWidth: 0 }}>
              <div className="oc-mgr-name">{mgrName}</div>
              <div className="oc-mgr-title">{mgr.jobTitle || t('orgchart.manager')}</div>
            </div>
          </div>
        ) : (
          <div className="oc-vacant">{t('orgchart.vacantManager')}</div>
        )}
        <div className="oc-meta">
          <span>{t('orgchart.employeesCount', { n: node.totalEmployees })}</span>
          {node.office && <span>{lang === 'en' ? node.office.nameEn : node.office.nameAr}</span>}
        </div>
        {node.employees.length > 0 && (
          <div className="oc-faces">
            {node.employees.slice(0, 5).map((e) => <EmployeePhoto key={e.id} employee={e} size={26} style={{ marginInlineStart: -6, border: '2px solid #fff' }} />)}
            {node.employees.length > 5 && <span className="oc-more">+{node.employees.length - 5}</span>}
          </div>
        )}
      </div>
      {canToggle && (
        <button type="button" className="oc-toggle" onClick={(e) => { e.stopPropagation(); onToggle(node.id); }}
          aria-label={collapsed ? t('orgchart.expand') : t('orgchart.collapse')}>
          {collapsed ? `+${node.children.length}` : 'âˆ’'}
        </button>
      )}
    </div>
  );
}

function Branch({ node, ctx }) {
  const collapsed = ctx.collapsed.has(node.id) && !ctx.ancestors.has(node.id);
  const hasKids = node.children.length > 0;
  return (
    <li>
      <UnitCard node={node} lang={ctx.lang} onOpen={ctx.onOpen} onToggle={ctx.onToggle} collapsed={collapsed}
        hit={ctx.hits.has(node.id)} canToggle={hasKids} />
      {hasKids && !collapsed && (
        <ul>{node.children.map((c) => <Branch key={c.id} node={c} ctx={ctx} />)}</ul>
      )}
    </li>
  );
}

export default function OrgChartPage() {
  const { t, i18n } = useTranslation();
  const { can } = useAuth();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [officeId, setOfficeId] = useState(null);
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState('v');
  const [zoom, setZoom] = useState(1);
  const [collapsed, setCollapsed] = useState(null); // null => default (depth >= 2 collapsed)
  const [unit, setUnit] = useState(null);
  const [photoFor, setPhotoFor] = useState(null);
  const [mode, setMode] = useState('structure');
  const [selectedId, setSelectedId] = useState(null);
  const [unitModal, setUnitModal] = useState(null); // { unit?, defaults? }
  const [expandedItems, setExpandedItems] = useState(new Set());
  const [collapsedTop, setCollapsedTop] = useState(null);
  const [collapsedCols, setCollapsedCols] = useState(new Set());
  const [officeNode, setOfficeNode] = useState(null);
  const qc = useQueryClient();
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const wrapRef = useRef(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['org-chart', officeId],
    queryFn: async () => (await api.get('/organization/chart', { params: { officeId: officeId || undefined } })).data,
  });

  const root = useMemo(() => {
    if (!data) return null;
    if (data.roots.length === 1) return data.roots[0];
    return {
      id: '__root', nameAr: 'منظمة ثمر للبيئة والتنمية', nameEn: 'SAMAR Organization', type: 'board', manager: null, employees: [],
      children: data.roots, totalEmployees: data.roots.reduce((s, r) => s + r.totalEmployees, 0), office: null,
    };
  }, [data]);

  const defaultCollapsed = useMemo(() => {
    const s = new Set();
    const walk = (n, d) => { if (d >= 2 && n.children.length) s.add(n.id); n.children.forEach((c) => walk(c, d + 1)); };
    if (root) walk(root, 0);
    return s;
  }, [root]);

  const collapsedSet = collapsed || defaultCollapsed;
  const { hits, ancestors } = useMemo(() => (root ? computeMatches(root, query) : { hits: new Set(), ancestors: new Set() }), [root, query]);

  const toggle = (id) => {
    const next = new Set(collapsedSet);
    if (next.has(id)) next.delete(id); else next.add(id);
    setCollapsed(next);
  };

  // Keep the freshest copy of the opened unit (after photo changes).
  const findNode = (id, n = root) => {
    if (!n) return null;
    if (n.id === id) return n;
    for (const c of n.children) { const f = findNode(id, c); if (f) return f; }
    return null;
  };
  const openUnit = unit ? findNode(unit.id) || unit : null;

  const onWheel = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom((z) => Math.min(2, Math.max(0.3, +(z + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2))));
  };
  const onMouseDown = (e) => {
    if (e.target.closest('.oc-card')) return;
    const el = wrapRef.current;
    dragRef.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop };
  };
  const onMouseMove = (e) => {
    if (!dragRef.current) return;
    const el = wrapRef.current;
    el.scrollLeft = dragRef.current.l - (e.clientX - dragRef.current.x);
    el.scrollTop = dragRef.current.t - (e.clientY - dragRef.current.y);
  };
  const endDrag = () => { dragRef.current = null; };

  const toImage = async () => {
    const { toPng } = await import('html-to-image');
    return toPng(canvasRef.current, { backgroundColor: '#ffffff', pixelRatio: 2, style: { transform: 'none' } });
  };
  const exportPng = async () => {
    try {
      const url = await toImage();
      const a = document.createElement('a');
      a.href = url; a.download = 'samar-org-chart.png'; a.click();
    } catch (e) { message.error(t('common.error')); }
  };
  const printChart = async () => {
    try {
      const url = await toImage();
      const w = window.open('', '_blank');
      if (!w) return;
      w.document.write(`<html><head><title>SAMAR OS</title><style>@page{size:landscape;margin:8mm}body{margin:0}img{max-width:100%}</style></head><body><img src="${url}" onload="window.print()"/></body></html>`);
      w.document.close();
    } catch (e) { message.error(t('common.error')); }
  };

  const ctx = { collapsed: collapsedSet, ancestors, hits, lang, onOpen: setUnit, onToggle: toggle };
  const canEditPhoto = can(['hr:update']);
  const canEditOrg = can('organization:update');
  const canAddOrg = can('organization:create');
  const toggleItem = (id) => setExpandedItems((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleCol = (k) => setCollapsedCols((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const openNode = (n) => { setSelectedId(n.id); setUnit(n); };
  const openOffice = (o) => setUnit({ id: `office-${o.id}`, nameAr: o.nameAr, nameEn: o.nameEn, type: 'office', code: o.code, manager: o.manager, employees: [], children: [], office: null, description: [o.city, o.governorate].filter(Boolean).join(' - ') });
  const expandAllStructure = () => {
    if (!root) return;
    setExpandedItems(new Set(allIds(root)));
    setCollapsedCols(new Set());
    setCollapsedTop(null);
  };
  const collapseAllStructure = () => { setExpandedItems(new Set()); setCollapsedCols(new Set(['d', 'o', 'a'])); };
  const selectedNode = selectedId && root ? findNode(selectedId) : null;
  const bootstrap = async () => {
    try {
      await api.post('/organization/structure/bootstrap');
      message.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: ['org-chart'] });
    } catch (e) { message.error((e.response && e.response.data && e.response.data.message) || t('common.error')); }
  };
  const empName = (e) => (lang === 'en' ? e.fullNameEn || e.fullNameAr : e.fullNameAr);

  const EmpRow = ({ e, isManager }) => (
    <List.Item
      actions={canEditPhoto ? [<Button key="p" size="small" icon={<CameraOutlined />} onClick={() => setPhotoFor(e)}>{t('orgchart.photo')}</Button>] : []}>
      <List.Item.Meta
        avatar={<EmployeePhoto employee={e} size={48} />}
        title={<>{empName(e)} {isManager && <Tag color="gold">{t('orgchart.manager')}</Tag>}</>}
        description={<>{e.jobTitle}{e.employeeNumber ? ` - ${e.employeeNumber}` : ''}</>}
      />
    </List.Item>
  );

  return (
    <div>
      <PageHeader title={t('orgchart.title')} subtitle={t('orgchart.subtitle')}
        extra={data && <Space wrap><Tag color="green">{t('orgchart.units')}: {data.stats.units}</Tag><Tag color="blue">{t('orgchart.employees')}: {data.stats.employees}</Tag>{data.stats.unassigned > 0 && <Tag color="orange">{t('orgchart.unassigned')}: {data.stats.unassigned}</Tag>}</Space>} />

      <Card size="small" style={{ marginBottom: 12 }}>
        <Space wrap>
          {canAddOrg && <Button type="primary" icon={<PlusOutlined />} onClick={() => setUnitModal({ defaults: selectedNode ? { parentId: selectedNode.id } : {} })}>{t('orgchart.addUnit')}</Button>}
          {canEditOrg && <Button icon={<EditOutlined />} disabled={!selectedNode || selectedNode.id === '__root'} onClick={() => setUnitModal({ unit: selectedNode })}>{t('common.edit')}</Button>}          <Input.Search allowClear style={{ width: 260 }} placeholder={t('orgchart.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div style={{ width: 220 }}><LookupSelect resource="offices" value={officeId} onChange={setOfficeId} placeholder={t('orgchart.allOffices')} /></div>
          <Segmented value={mode} onChange={setMode}
            options={[{ value: 'structure', label: t('orgchart.modeStructure') }, { value: 'tree', label: t('orgchart.modeTree') }]} />
          {mode === 'tree' && <Segmented value={layout} onChange={setLayout}
            options={[{ value: 'v', icon: <ApartmentOutlined />, label: t('orgchart.vertical') }, { value: 'h', icon: <ColumnWidthOutlined />, label: t('orgchart.horizontal') }]} />}
          <Tooltip title={t('orgchart.expandAll')}><Button icon={<ExpandAltOutlined />} onClick={() => (mode === 'tree' ? setCollapsed(new Set()) : expandAllStructure())} /></Tooltip>
          <Tooltip title={t('orgchart.collapseAll')}><Button icon={<ShrinkOutlined />} onClick={() => (mode === 'tree' ? root && setCollapsed(new Set(allIds(root).filter((id) => id !== root.id))) : collapseAllStructure())} /></Tooltip>
          {mode === 'tree' && (
          <Button.Group>
            <Button icon={<MinusOutlined />} onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.1).toFixed(2)))} />
            <Button onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</Button>
            <Button icon={<PlusOutlined />} onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))} />
          </Button.Group>)}
          <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()} />
          <Button icon={<DownloadOutlined />} onClick={exportPng}>PNG</Button>
          <Button icon={<PrinterOutlined />} onClick={printChart}>{t('orgchart.printPdf')}</Button>
        </Space>
      </Card>

      {isLoading && <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>}
      {isError && <Alert type="error" message={t('common.error')} />}
      {data && !root && <Empty />}
      {data && data.roots.length === 0 && (
        <Card><Empty description={t('orgchart.empty')}>
          {canAddOrg && <Space><Button type="primary" onClick={bootstrap}>{t('orgchart.bootstrap')}</Button><Button onClick={() => setUnitModal({})}>{t('orgchart.addUnit')}</Button></Space>}
        </Empty></Card>
      )}

      {root && data.roots.length > 0 && mode === 'structure' && (
        <div className="ds-canvas" ref={canvasRef}>
          <StructureView data={data} lang={lang} expanded={expandedItems} toggle={toggleItem} collapsedTop={collapsedTop}
            toggleTop={(id) => setCollapsedTop((c) => (c === id ? null : id))} collapsedCols={collapsedCols} toggleCol={toggleCol}
            onOpen={openNode} onOpenOffice={openOffice} selectedId={selectedId} />
        </div>
      )}

      {root && data.roots.length > 0 && mode === 'tree' && (
        <div className="oc-wrap" ref={wrapRef} onWheel={onWheel} onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={endDrag} onMouseLeave={endDrag}>
          <div className={`oc-tree ${layout === 'h' ? 'oc-h' : 'oc-v'}`} ref={canvasRef}
            style={{ transform: `scale(${zoom})`, transformOrigin: layout === 'h' ? 'top start' : 'top center' }}>
            <ul><Branch node={root} ctx={ctx} /></ul>
          </div>
        </div>
      )}

      {data && data.unassigned.length > 0 && (
        <Card size="small" style={{ marginTop: 12 }} title={`${t('orgchart.unassigned')} (${data.unassigned.length})`}>
          <Space wrap>
          {canAddOrg && <Button type="primary" icon={<PlusOutlined />} onClick={() => setUnitModal({ defaults: selectedNode ? { parentId: selectedNode.id } : {} })}>{t('orgchart.addUnit')}</Button>}
          {canEditOrg && <Button icon={<EditOutlined />} disabled={!selectedNode || selectedNode.id === '__root'} onClick={() => setUnitModal({ unit: selectedNode })}>{t('common.edit')}</Button>}            {data.unassigned.map((e) => (
              <Tag key={e.id} style={{ padding: 4, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: canEditPhoto ? 'pointer' : 'default' }}
                onClick={() => canEditPhoto && setPhotoFor(e)}>
                <EmployeePhoto employee={e} size={22} /> {empName(e)}
              </Tag>
            ))}
          </Space>
        </Card>
      )}

      <Drawer open={!!openUnit} onClose={() => setUnit(null)} width={440} title={openUnit && (lang === 'en' ? openUnit.nameEn : openUnit.nameAr)}>
        {openUnit && (
          <>
            {canEditOrg && openUnit.type !== 'office' && openUnit.id !== '__root' && (
              <Button icon={<EditOutlined />} style={{ marginBottom: 12 }} onClick={() => { setUnitModal({ unit: openUnit }); setUnit(null); }}>{t('common.edit')}</Button>
            )}
            {openUnit.description && <Typography.Paragraph type="secondary">{openUnit.description}</Typography.Paragraph>}
            <Space wrap style={{ marginBottom: 8 }}>
              {openUnit.code && <Tag>{openUnit.code}</Tag>}
              <Tag color="green">{t(`ev.${openUnit.type}`, { defaultValue: openUnit.type })}</Tag>
              {openUnit.office && <Tag color="blue">{lang === 'en' ? openUnit.office.nameEn : openUnit.office.nameAr}</Tag>}
            </Space>
            <List
              header={<b>{t('orgchart.team')}</b>}
              locale={{ emptyText: t('orgchart.noEmployees') }}
              dataSource={[...(openUnit.manager ? [{ ...openUnit.manager, __m: true }] : []), ...openUnit.employees]}
              renderItem={(e) => <EmpRow e={e} isManager={e.__m} />}
            />
          </>
        )}
      </Drawer>

      <PhotoUploadModal employee={photoFor} open={!!photoFor} onClose={() => setPhotoFor(null)} />
      <UnitFormModal open={!!unitModal} unit={unitModal && unitModal.unit} defaults={unitModal && unitModal.defaults}
        onClose={() => setUnitModal(null)} onPhoto={(emp) => setPhotoFor(emp)} />
    </div>
  );
}
