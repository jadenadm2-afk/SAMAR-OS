import { Link } from 'react-router-dom';
import { Card, Col, List, Progress, Row, Skeleton, Space, Statistic, Tag, Typography } from 'antd';
import {
  AlertOutlined, BankOutlined, CheckSquareOutlined, DollarOutlined, GlobalOutlined, InboxOutlined, ProjectOutlined,
  SafetyOutlined, ShoppingCartOutlined, TeamOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import PageHeader from '../components/PageHeader';
import { StatusTag } from '../components/EnumSelect';
import { fmtCompact, fmtDate, fmtMoney } from '../services/format';
import { chartPalette, colors } from '../theme';
import { displayName, tEnum } from '../i18n';

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const lang = i18n.language;
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get('/dashboard')).data.data,
  });

  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 10 }} />;

  const kpis = [
    { key: 'budgetExecution', label: t('dashboard.budgetExecution'), value: data.kpis.budgetExecution },
    { key: 'projectProgress', label: t('dashboard.projectProgress'), value: data.kpis.projectProgress },
    { key: 'taskCompletion', label: t('dashboard.taskCompletion'), value: data.kpis.taskCompletion },
    { key: 'indicatorAchievement', label: t('dashboard.indicatorAchievement'), value: data.kpis.indicatorAchievement },
    { key: 'beneficiaryReach', label: t('dashboard.beneficiaryReach'), value: data.kpis.beneficiaryReach },
  ].filter((k) => k.value !== null && k.value !== undefined);

  const projectPie = data.programs
    ? Object.entries(data.programs.byStatus).map(([k, v]) => ({ name: tEnum(t, k), value: v }))
    : [];

  return (
    <div>
      <PageHeader title={t('dashboard.welcome', { name: user.fullName })} subtitle={t('dashboard.subtitle')} />

      {/* Top KPI cards */}
      <Row gutter={[14, 14]}>
        {data.programs && (
          <>
            <Col xs={12} sm={8} lg={6}>
              <Card className="stat-card" size="small">
                <Statistic title={t('dashboard.totalProjects')} value={data.programs.totalProjects} prefix={<ProjectOutlined style={{ color: colors.darkGreen }} />} />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('dashboard.activeProjects')}: {data.programs.activeProjects} | {t('dashboard.completedProjects')}: {data.programs.completedProjects}
                </Typography.Text>
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={6}>
              <Card className="stat-card" size="small">
                <Statistic title={t('dashboard.totalBudget')} value={fmtCompact(data.programs.totalBudget)} prefix={<DollarOutlined style={{ color: colors.gold }} />} suffix="USD" />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('dashboard.activitiesInProgress')}: {data.programs.activitiesInProgress}
                </Typography.Text>
              </Card>
            </Col>
          </>
        )}
        {data.finance && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.expense')} value={fmtCompact(data.finance.expense)} prefix={<DollarOutlined style={{ color: colors.danger }} />} suffix="USD" />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('dashboard.income')}: {fmtCompact(data.finance.income)} USD
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.hr && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.employees')} value={data.hr.totalEmployees} prefix={<TeamOutlined style={{ color: colors.green }} />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('dashboard.offices')}: {data.organization.offices} | {t('dashboard.pendingLeaves')}: {data.hr.pendingLeaves}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.tasks && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.overdueTasks')} value={data.tasks.overdue} valueStyle={{ color: data.tasks.overdue ? colors.danger : colors.green }} prefix={<CheckSquareOutlined />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('common.total')}: {data.tasks.total}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.procurement && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.pendingRequests')} value={data.procurement.pendingRequests} prefix={<ShoppingCartOutlined style={{ color: colors.blue }} />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('dashboard.openOrders')}: {data.procurement.openOrders}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.inventory && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.lowStock')} value={data.inventory.lowStock} valueStyle={{ color: data.inventory.lowStock ? colors.orange : colors.green }} prefix={<InboxOutlined />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('menu.assets')}: {data.inventory.assets} | {t('dashboard.maintenanceDue')}: {data.inventory.maintenanceDue}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.partners && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('menu.agreements')} value={data.partners.activeAgreements} prefix={<GlobalOutlined style={{ color: colors.darkGreen }} />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('dashboard.expiringAgreements')}: {data.partners.expiringSoon} | {t('dashboard.reportsDue')}: {data.partners.reportsDue}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {data.psea && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.openCases')} value={data.psea.openCases} prefix={<SafetyOutlined style={{ color: colors.danger }} />} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {t('dashboard.newComplaints')}: {data.psea.newComplaints}
              </Typography.Text>
            </Card>
          </Col>
        )}
        {!data.hr && (
          <Col xs={12} sm={8} lg={6}>
            <Card className="stat-card" size="small">
              <Statistic title={t('dashboard.offices')} value={data.organization.offices} prefix={<BankOutlined style={{ color: colors.darkGreen }} />} />
            </Card>
          </Col>
        )}
      </Row>

      {/* Institutional KPIs */}
      {kpis.length > 0 && (
        <Card title={t('dashboard.kpis')} style={{ marginTop: 16 }} size="small">
          <Row gutter={[16, 16]}>
            {kpis.map((k) => (
              <Col key={k.key} xs={12} sm={8} md={Math.max(4, Math.floor(24 / kpis.length))}>
                <div style={{ textAlign: 'center' }}>
                  <Progress type="dashboard" percent={Math.min(100, Math.round(k.value))} strokeColor={colors.darkGreen} size={96} />
                  <div style={{ fontWeight: 600, marginTop: 4 }}>{k.label}</div>
                </div>
              </Col>
            ))}
          </Row>
        </Card>
      )}

      {/* Charts */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        {data.finance && (
          <Col xs={24} lg={14}>
            <Card title={t('dashboard.incomeVsExpense', { year: data.finance.year })} size="small">
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={data.finance.monthly}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" tickFormatter={(m) => m.slice(5)} />
                    <YAxis tickFormatter={fmtCompact} />
                    <Tooltip formatter={(v) => fmtMoney(v, 'USD')} />
                    <Legend />
                    <Bar dataKey="income" name={t('dashboard.income')} fill={colors.green} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name={t('dashboard.expense')} fill={colors.gold} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Col>
        )}
        {projectPie.length > 0 && (
          <Col xs={24} lg={data.finance ? 10 : 12}>
            <Card title={t('dashboard.projectsByStatus')} size="small">
              <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={projectPie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3} label>
                      {projectPie.map((_, i) => (
                        <Cell key={i} fill={chartPalette[i % chartPalette.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Col>
        )}
      </Row>

      {/* Lists */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card title={t('dashboard.myTasks')} size="small" extra={<Link to="/tasks">{t('common.viewAll')}</Link>}>
            <List
              size="small"
              dataSource={data.myTasks.upcoming}
              locale={{ emptyText: t('common.noData') }}
              renderItem={(item) => (
                <List.Item extra={<Space><StatusTag value={item.priority} /><span>{fmtDate(item.dueDate)}</span></Space>}>
                  <List.Item.Meta title={item.title} description={<Progress percent={item.progress} size="small" style={{ maxWidth: 160 }} />} />
                </List.Item>
              )}
            />
          </Card>
        </Col>
        {data.programs && (
          <Col xs={24} lg={12}>
            <Card title={t('dashboard.activeProjectsList')} size="small" extra={<Link to="/projects">{t('common.viewAll')}</Link>}>
              <List
                size="small"
                dataSource={data.programs.projects}
                locale={{ emptyText: t('common.noData') }}
                renderItem={(p) => (
                  <List.Item extra={<StatusTag value={p.status} />}>
                    <List.Item.Meta
                      title={displayName(p, lang)}
                      description={<Progress percent={p.progress} size="small" strokeColor={colors.darkGreen} style={{ maxWidth: 200 }} />}
                    />
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        )}
        {data.finance && data.finance.pendingApprovals && (
          <Col xs={24} lg={12}>
            <Card title={<Space><WarningOutlined style={{ color: colors.gold }} />{t('dashboard.pendingApprovals')}</Space>} size="small">
              <Space wrap>
                <Link to="/finance/transactions"><Tag color="gold">{t('menu.transactions')}: {data.finance.pendingApprovals.transactions}</Tag></Link>
                <Link to="/finance/payments"><Tag color="gold">{t('menu.payments')}: {data.finance.pendingApprovals.payments}</Tag></Link>
                <Link to="/finance/advances"><Tag color="gold">{t('menu.advances')}: {data.finance.pendingApprovals.advances}</Tag></Link>
                <Link to="/finance/budgets"><Tag color="gold">{t('menu.budgets')}: {data.finance.pendingApprovals.budgets}</Tag></Link>
              </Space>
            </Card>
          </Col>
        )}
        {data.meetings && (
          <Col xs={24} lg={12}>
            <Card title={t('dashboard.upcomingMeetings')} size="small" extra={<Link to="/meetings">{t('common.viewAll')}</Link>}>
              <List
                size="small"
                dataSource={data.meetings.upcoming}
                locale={{ emptyText: t('common.noData') }}
                renderItem={(m) => (
                  <List.Item extra={<Tag>{fmtDate(m.scheduledAt)}</Tag>}>
                    <List.Item.Meta title={m.title} description={m.location || tEnum(t, m.type)} />
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        )}
      </Row>
      {data.unreadNotifications > 0 && (
        <Card size="small" style={{ marginTop: 16, borderInlineStart: `4px solid ${colors.gold}` }}>
          <Space>
            <AlertOutlined style={{ color: colors.gold }} />
            <span>{t('dashboard.notifications')}: <strong>{data.unreadNotifications}</strong></span>
          </Space>
        </Card>
      )}
    </div>
  );
}
