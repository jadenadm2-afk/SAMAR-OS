import { Navigate, Route, Routes } from 'react-router-dom';
import { Button, Result, Spin } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import MainLayout from '../layouts/MainLayout';
import ResourcePage from '../components/ResourcePage';
import { RESOURCES } from '../modules/resources';
import LoginPage from '../pages/LoginPage';
import DashboardPage from '../pages/DashboardPage';
import UsersPage from '../pages/UsersPage';
import RolesPage from '../pages/RolesPage';
import DocumentsPage from '../pages/DocumentsPage';
import ReportsPage from '../pages/ReportsPage';
import AuditLogsPage from '../pages/AuditLogsPage';
import ProfilePage from '../pages/ProfilePage';
import OrgChartPage from '../pages/OrgChartPage';
import ApprovalsPage from '../pages/ApprovalsPage';
import ApprovalWorkflowsPage from '../pages/ApprovalWorkflowsPage';
import SelfServicePage from '../pages/SelfServicePage';
import PublicComplaintPage from '../pages/PublicComplaintPage';
import { PseaCasesPage, PseaComplaintsPage, PseaStatsPage } from '../pages/PseaPage';

function Guard({ perm, children }) {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (perm && !can(perm)) {
    return (
      <Result
        status="403"
        title="403"
        subTitle={t('common.forbidden')}
        extra={<Button type="primary" href="/">{t('common.goHome')}</Button>}
      />
    );
  }
  return children;
}

const Res = ({ id }) => (
  <Guard perm={`${RESOURCES[id].module}:view`}>
    <ResourcePage config={RESOURCES[id]} />
  </Guard>
);

export default function AppRoutes() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/report-concern" element={<PublicComplaintPage />} />
      <Route path="/" element={<Guard><MainLayout /></Guard>}>
        <Route index element={<Guard perm="dashboard:view"><DashboardPage /></Guard>} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="self-service" element={<Guard perm="selfservice:view"><SelfServicePage /></Guard>} />

        {/* Organization */}
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="admin/approval-workflows" element={<Guard perm="approvals:update"><ApprovalWorkflowsPage /></Guard>} />
        <Route path="org-chart" element={<Guard perm="organization:view"><OrgChartPage /></Guard>} />
        <Route path="admin/org-units" element={<Res id="orgUnits" />} />
        <Route path="admin/departments" element={<Res id="departments" />} />
        <Route path="admin/offices" element={<Res id="offices" />} />
        <Route path="admin/users" element={<Guard perm="users:view"><UsersPage /></Guard>} />
        <Route path="admin/roles" element={<Guard perm="roles:view"><RolesPage /></Guard>} />
        <Route path="admin/audit" element={<Guard perm="audit:view"><AuditLogsPage /></Guard>} />

        {/* HR */}
        <Route path="hr/employees" element={<Res id="employees" />} />
        <Route path="hr/contracts" element={<Res id="contracts" />} />
        <Route path="hr/leave-requests" element={<Res id="leaveRequests" />} />
        <Route path="hr/attendance" element={<Res id="attendance" />} />
        <Route path="hr/performance-reviews" element={<Res id="performanceReviews" />} />
        <Route path="hr/trainings" element={<Res id="trainings" />} />

        {/* Programs & Tasks */}
        <Route path="programs" element={<Res id="programs" />} />
        <Route path="projects" element={<Res id="projects" />} />
        <Route path="activities" element={<Res id="activities" />} />
        <Route path="project-risks" element={<Res id="risks" />} />
        <Route path="tasks" element={<Res id="tasks" />} />

        {/* Finance */}
        <Route path="finance/budgets" element={<Res id="budgets" />} />
        <Route path="finance/budget-lines" element={<Res id="budgetLines" />} />
        <Route path="finance/transactions" element={<Res id="transactions" />} />
        <Route path="finance/payments" element={<Res id="payments" />} />
        <Route path="finance/advances" element={<Res id="advances" />} />

        {/* Procurement */}
        <Route path="procurement/suppliers" element={<Res id="suppliers" />} />
        <Route path="procurement/purchase-requests" element={<Res id="purchaseRequests" />} />
        <Route path="procurement/quotations" element={<Res id="quotations" />} />
        <Route path="procurement/purchase-orders" element={<Res id="purchaseOrders" />} />

        {/* Inventory */}
        <Route path="inventory/items" element={<Res id="inventoryItems" />} />
        <Route path="inventory/movements" element={<Res id="stockMovements" />} />
        <Route path="inventory/assets" element={<Res id="assets" />} />

        {/* Partners */}
        <Route path="partners/donors" element={<Res id="donors" />} />
        <Route path="partners/partners" element={<Res id="partners" />} />
        <Route path="partners/agreements" element={<Res id="agreements" />} />

        {/* Documents */}
        <Route path="documents" element={<Guard perm="documents:view"><DocumentsPage /></Guard>} />

        {/* MEAL */}
        <Route path="meal/indicators" element={<Res id="indicators" />} />
        <Route path="meal/indicator-results" element={<Res id="indicatorResults" />} />
        <Route path="meal/plans" element={<Res id="mealPlans" />} />
        <Route path="meal/visits" element={<Res id="visits" />} />
        <Route path="meal/evaluations" element={<Res id="evaluations" />} />

        {/* PSEA */}
        <Route path="psea/complaints" element={<Guard perm="psea:view"><PseaComplaintsPage /></Guard>} />
        <Route path="psea/cases" element={<Guard perm="psea:view"><PseaCasesPage /></Guard>} />
        <Route path="psea/referrals" element={<Res id="referrals" />} />
        <Route path="psea/stats" element={<Guard perm="psea:view"><PseaStatsPage /></Guard>} />

        {/* Meetings */}
        <Route path="meetings" element={<Res id="meetings" />} />
        <Route path="meetings/decisions" element={<Res id="decisions" />} />

        {/* Reports */}
        <Route path="reports" element={<Guard perm="reports:view"><ReportsPage /></Guard>} />

        <Route path="*" element={<Result status="404" title="404" subTitle={t('common.notFound')} extra={<Button type="primary" href="/">{t('common.goHome')}</Button>} />} />
      </Route>
    </Routes>
  );
}
