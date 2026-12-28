import {
  ApartmentOutlined, BankOutlined, DownOutlined, EnvironmentOutlined, InfoCircleOutlined, LeftOutlined, RightOutlined,
  TeamOutlined, UpOutlined, UserOutlined, AppstoreOutlined, ClusterOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { EmployeePhoto } from './EmployeePhoto';

const flatten = (nodes, acc = []) => {
  nodes.forEach((n) => { acc.push(n); flatten(n.children, acc); });
  return acc;
};
const nm = (o, lang) => (o ? (lang === 'en' ? o.nameEn || o.nameAr : o.nameAr) : '');
const empNm = (e, lang) => (e ? (lang === 'en' ? e.fullNameEn || e.fullNameAr : e.fullNameAr) : '');

function Chevron({ open, rtl }) {
  if (open) return <DownOutlined />;
  return rtl ? <LeftOutlined /> : <RightOutlined />;
}

/** One row (department / unit) with the head's photo; expands to sub-units and staff. */
function Item({ node, lang, rtl, expanded, toggle, onOpen, selectedId, depth = 0 }) {
  const { t } = useTranslation();
  const isOpen = expanded.has(node.id);
  const hasMore = node.children.length > 0 || node.employees.length > 0;
  const mgr = node.manager;
  return (
    <div className={`ds-item${selectedId === node.id ? ' ds-selected' : ''}`} style={{ marginInlineStart: depth * 14 }}>
      <div className="ds-item-row" onClick={() => onOpen(node)} role="button" tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onOpen(node)}>
        <EmployeePhoto employee={mgr} size={depth ? 30 : 40} />
        <div className="ds-item-text">
          <div className="ds-item-ar">{node.nameAr}</div>
          <div className="ds-item-en" dir="ltr">{node.nameEn}</div>
          {mgr && <div className="ds-item-mgr">{empNm(mgr, lang)}</div>}
        </div>
        {hasMore ? (
          <button type="button" className="ds-chev" aria-label={t('orgchart.expand')}
            onClick={(e) => { e.stopPropagation(); toggle(node.id); }}><Chevron open={isOpen} rtl={rtl} /></button>
        ) : <span className="ds-chev ds-chev-empty"><Chevron open={false} rtl={rtl} /></span>}
      </div>
      {isOpen && (
        <div className="ds-sub">
          {node.children.map((c) => <Item key={c.id} node={c} lang={lang} rtl={rtl} expanded={expanded} toggle={toggle} onOpen={onOpen} selectedId={selectedId} depth={depth + 1} />)}
          {node.employees.map((e) => (
            <div key={e.id} className="ds-emp" onClick={() => onOpen(node)}>
              <EmployeePhoto employee={e} size={26} />
              <span>{empNm(e, lang)}</span>
              {e.jobTitle && <small>{e.jobTitle}</small>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Column({ icon, title, titleEn, tone, collapsed, onToggle, children, count }) {
  return (
    <div className="ds-col">
      <div className={`ds-col-head ds-${tone}`}>
        <span className="ds-col-icon">{icon}</span>
        <span className="ds-col-title"><b>{title}</b><small dir="ltr">{titleEn}</small></span>
        <button type="button" className="ds-col-toggle" onClick={onToggle} aria-label="toggle">{collapsed ? <DownOutlined /> : <UpOutlined />}</button>
      </div>
      {!collapsed && <div className="ds-col-body" data-count={count}>{children}</div>}
    </div>
  );
}

/** The designed organizational structure (assembly → board → executive → 3 groups). */
export default function StructureView({ data, lang, expanded, toggle, collapsedTop, toggleTop, collapsedCols, toggleCol, onOpen, onOpenOffice, selectedId }) {
  const { t } = useTranslation();
  const rtl = lang === 'ar';
  const flat = flatten(data.roots);
  const ga = flat.find((n) => n.type === 'general_assembly');
  const board = flat.find((n) => n.type === 'board');
  const exec = flat.find((n) => n.type === 'executive');
  const chain = new Set([ga, board, exec].filter(Boolean).map((n) => n.id));
  const parent = exec || board || ga;
  const source = parent ? parent.children : data.roots.filter((r) => !chain.has(r.id));
  const departments = source.filter((n) => n.type === 'directorate');
  const affiliated = source.filter((n) => n.type !== 'directorate' && !chain.has(n.id));
  const staffTotal = data.stats.employees;
  const deptCount = flat.filter((n) => n.type === 'directorate').length;
  const unitCount = flat.filter((n) => n.type === 'unit').length;

  const itemProps = { lang, rtl, expanded, toggle, onOpen, selectedId };

  const cols = {
    departments: (
      <Column key="d" tone="green" icon={<BankOutlined />} title="الإدارات المركزية" titleEn="Central Departments"
        collapsed={collapsedCols.has('d')} onToggle={() => toggleCol('d')} count={departments.length}>
        {departments.map((n) => <Item key={n.id} node={n} {...itemProps} />)}
        {!departments.length && <div className="ds-empty">{t('orgchart.noItems')}</div>}
      </Column>
    ),
    offices: (
      <Column key="o" tone="teal" icon={<EnvironmentOutlined />} title="المكاتب والفروع" titleEn="Offices & Branches"
        collapsed={collapsedCols.has('o')} onToggle={() => toggleCol('o')} count={data.offices.length}>
        {data.offices.map((o) => (
          <div key={o.id} className="ds-item">
            <div className="ds-item-row" onClick={() => onOpenOffice(o)} role="button" tabIndex={0}>
              <EmployeePhoto employee={o.manager} size={40} />
              <div className="ds-item-text">
                <div className="ds-item-ar">{o.nameAr}</div>
                <div className="ds-item-en" dir="ltr">{o.nameEn}</div>
                {o.manager && <div className="ds-item-mgr">{empNm(o.manager, lang)}</div>}
              </div>
              <span className="ds-chev ds-chev-empty"><Chevron open={false} rtl={rtl} /></span>
            </div>
          </div>
        ))}
        {!data.offices.length && <div className="ds-empty">{t('orgchart.noItems')}</div>}
      </Column>
    ),
    affiliated: (
      <Column key="a" tone="green" icon={<AppstoreOutlined />} title="الوحدات التابعة" titleEn="Affiliated Units"
        collapsed={collapsedCols.has('a')} onToggle={() => toggleCol('a')} count={affiliated.length}>
        {affiliated.map((n) => <Item key={n.id} node={n} {...itemProps} />)}
        {!affiliated.length && <div className="ds-empty">{t('orgchart.noItems')}</div>}
      </Column>
    ),
  };
  // Visual order follows the reading direction: Arabic shows Departments on the left, Affiliated Units on the right.
  const order = rtl ? [cols.affiliated, cols.offices, cols.departments] : [cols.departments, cols.offices, cols.affiliated];

  const TopCard = ({ node, tone, icon, big, collapsible, id }) => (
    <div className={`ds-top ds-${tone}${big ? ' ds-top-big' : ''}${selectedId === node.id ? ' ds-selected' : ''}`}>
      <div className="ds-top-main" onClick={() => onOpen(node)} role="button" tabIndex={0}>
        {big ? <EmployeePhoto employee={node.manager} size={64} style={{ border: '3px solid #fff' }} /> : <span className="ds-top-icon">{icon}</span>}
        <div className="ds-top-text">
          <b>{node.nameAr}</b>
          <small dir="ltr">{node.nameEn}</small>
          {big && node.manager && <span className="ds-top-mgr">{empNm(node.manager, lang)}{node.manager.jobTitle ? ` · ${node.manager.jobTitle}` : ''}</span>}
        </div>
        {big && <InfoCircleOutlined />}
      </div>
      {collapsible && (
        <button type="button" className="ds-top-toggle" onClick={() => toggleTop(id)} aria-label="toggle">
          {collapsedTop === id ? <DownOutlined /> : <UpOutlined />}
        </button>
      )}
    </div>
  );

  return (
    <div className="ds-wrap">
      <div className="ds-chain">
        {ga && <TopCard node={ga} tone="dark" icon={<TeamOutlined />} collapsible id="ga" />}
        {ga && board && collapsedTop !== 'ga' && <span className="ds-vline" />}
        {board && collapsedTop !== 'ga' && <TopCard node={board} tone="mid" icon={<ClusterOutlined />} collapsible id="board" />}
        {board && exec && collapsedTop !== 'ga' && collapsedTop !== 'board' && <span className="ds-vline" />}
        {exec && collapsedTop !== 'ga' && collapsedTop !== 'board' && <TopCard node={exec} tone="exec" big />}
      </div>
      {collapsedTop !== 'ga' && collapsedTop !== 'board' && (
        <>
          <div className="ds-vline" />
          <div className="ds-cols">{order}</div>
        </>
      )}
      <div className="ds-stats">
        <div className="ds-stat"><TeamOutlined /><span><small>إجمالي الإدارات<br /><i dir="ltr">Departments</i></small></span><b>{deptCount}</b></div>
        <div className="ds-stat"><EnvironmentOutlined /><span><small>إجمالي المكاتب<br /><i dir="ltr">Offices</i></small></span><b>{data.offices.length}</b></div>
        <div className="ds-stat"><ApartmentOutlined /><span><small>إجمالي الوحدات<br /><i dir="ltr">Units</i></small></span><b>{unitCount}</b></div>
        <div className="ds-stat"><UserOutlined /><span><small>إجمالي الموظفين<br /><i dir="ltr">Staff</i></small></span><b>{staffTotal}</b></div>
      </div>
    </div>
  );
}
