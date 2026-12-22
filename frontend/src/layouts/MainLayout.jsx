import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Drawer, Dropdown, Grid, Layout, List, Menu, Popover, Space, Typography, Empty } from 'antd';
import { BellOutlined, GlobalOutlined, LockOutlined, LogoutOutlined, MenuOutlined, UserOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useAuth } from '../contexts/AuthContext';
import { MENU } from '../routes/menu';
import api from '../services/api';
import useOnline from '../hooks/useOnline';

dayjs.extend(relativeTime);
const { Sider, Header, Content } = Layout;

function buildItems(items, can, t) {
  return items
    .map((item) => {
      if (item.children) {
        const children = buildItems(item.children, can, t);
        if (!children.length) return null;
        return { key: item.key, icon: item.icon ? <item.icon /> : null, label: t(item.label), children };
      }
      if (item.perm && !can(item.perm)) return null;
      return { key: item.key, icon: item.icon ? <item.icon /> : null, label: t(item.label) };
    })
    .filter(Boolean);
}

function Brand({ collapsed }) {
  const { t } = useTranslation();
  return (
    <div className="samar-logo-block">
      <img src="/logo-mark.png" alt="SAMAR" />
      {!collapsed && (
        <div>
          <div className="title">SAMAR OS</div>
          <div className="subtitle">{t('app.org')}</div>
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications', { params: { limit: 15 } })).data,
    refetchInterval: 60000,
  });
  const markAll = async () => {
    await api.post('/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  const openItem = async (n) => {
    if (!n.isRead) await api.patch(`/notifications/${n.id}/read`);
    qc.invalidateQueries({ queryKey: ['notifications'] });
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  const content = (
    <div style={{ width: 340, maxHeight: 420, overflow: 'auto' }}>
      <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }}>
        <Typography.Text strong>{t('menu.notifications')}</Typography.Text>
        <Button type="link" size="small" onClick={markAll}>
          {t('pages.markAllRead')}
        </Button>
      </Space>
      {data && data.data.length ? (
        <List
          size="small"
          dataSource={data.data}
          renderItem={(n) => (
            <List.Item onClick={() => openItem(n)} style={{ cursor: 'pointer', background: n.isRead ? undefined : '#F3F8F1', paddingInline: 8 }}>
              <List.Item.Meta
                title={<span style={{ fontWeight: n.isRead ? 400 : 700 }}>{i18n.language === 'en' ? n.titleEn : n.titleAr}</span>}
                description={dayjs(n.createdAt).locale(i18n.language).fromNow()}
              />
            </List.Item>
          )}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common.noData')} />
      )}
    </div>
  );
  return (
    <Popover content={content} trigger="click" open={open} onOpenChange={setOpen} placement="bottomRight">
      <Badge count={data ? data.meta.unread : 0} size="small" offset={[-2, 2]}>
        <Button type="text" shape="circle" icon={<BellOutlined style={{ fontSize: 18 }} />} />
      </Badge>
    </Popover>
  );
}

export default function MainLayout() {
  const { t, i18n } = useTranslation();
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const online = useOnline();
  const rtl = i18n.language === 'ar';

  const items = useMemo(() => buildItems(MENU, can, t), [can, t]);
  const selected = useMemo(() => {
    const path = location.pathname;
    let best = '/';
    const walk = (list) =>
      list.forEach((i) => {
        if (i.children) walk(i.children);
        else if (i.key !== '/' && path.startsWith(i.key) && i.key.length > best.length) best = i.key;
      });
    walk(MENU);
    return best;
  }, [location.pathname]);
  const openGroup = useMemo(() => {
    const g = MENU.find((m) => m.children && m.children.some((c) => c.key === selected));
    return g ? [g.key] : [];
  }, [selected]);
  const [openKeys, setOpenKeys] = useState(openGroup);
  useEffect(() => setOpenKeys((k) => [...new Set([...k, ...openGroup])]), [openGroup]);

  const menu = (
    <Menu
      theme="dark"
      mode="inline"
      items={items}
      selectedKeys={[selected]}
      openKeys={collapsed && !isMobile ? undefined : openKeys}
      onOpenChange={setOpenKeys}
      onClick={({ key }) => {
        navigate(key);
        setDrawer(false);
      }}
      style={{ borderInlineEnd: 0, paddingBottom: 24 }}
    />
  );

  const toggleLang = () => i18n.changeLanguage(rtl ? 'en' : 'ar');
  const accountMenu = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: t('auth.profile'), onClick: () => navigate('/profile') },
      { key: 'password', icon: <LockOutlined />, label: t('auth.changePassword'), onClick: () => navigate('/profile?tab=password') },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, danger: true, label: t('auth.logout'), onClick: async () => { await logout(); navigate('/login'); } },
    ],
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {!isMobile && (
        <Sider width={260} collapsible collapsed={collapsed} onCollapse={setCollapsed} style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}>
          <Brand collapsed={collapsed} />
          {menu}
        </Sider>
      )}
      {isMobile && (
        <Drawer placement={rtl ? 'right' : 'left'} open={drawer} onClose={() => setDrawer(false)} width={270} styles={{ body: { padding: 0, background: '#1E5631' }, header: { display: 'none' } }}>
          <Brand />
          {menu}
        </Drawer>
      )}
      <Layout>
        {!online && <div className="offline-banner">{t('common.offline')}</div>}
        <Header className="samar-header">
          <Space>
            {isMobile && <Button type="text" icon={<MenuOutlined />} onClick={() => setDrawer(true)} />}
            {isMobile && <strong style={{ color: '#1E5631' }}>SAMAR OS</strong>}
          </Space>
          <Space size="middle">
            <Button type="text" icon={<GlobalOutlined />} onClick={toggleLang}>
              {rtl ? 'English' : 'العربية'}
            </Button>
            <Notifications />
            <Dropdown menu={accountMenu} trigger={['click']}>
              <Space style={{ cursor: 'pointer' }}>
                <Avatar style={{ background: '#E3A92B', color: '#1F2A22' }}>{(user.fullName || '?').trim().charAt(0)}</Avatar>
                {!isMobile && <span>{user.fullName}</span>}
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content className="samar-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
