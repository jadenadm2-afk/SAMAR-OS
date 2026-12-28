import {
  DashboardOutlined, TeamOutlined, ProjectOutlined, DollarOutlined, ShoppingCartOutlined, InboxOutlined, GlobalOutlined,
  FolderOpenOutlined, LineChartOutlined, SafetyOutlined, CalendarOutlined, CheckSquareOutlined, BarChartOutlined,
  SettingOutlined, UserOutlined, ApartmentOutlined, AuditOutlined,
} from '@ant-design/icons';

/**
 * Sidebar menu. Each leaf declares the permission(s) required to see it (any-of).
 * Groups are hidden automatically when no child is visible.
 */
export const MENU = [
  { key: '/', label: 'menu.dashboard', icon: DashboardOutlined, perm: 'dashboard:view' },
  { key: '/self-service', label: 'menu.selfService', icon: UserOutlined, perm: 'selfservice:view' },
  { key: '/org-chart', label: 'menu.orgChart', icon: ApartmentOutlined, perm: 'organization:view' },
  { key: '/approvals', label: 'menu.approvalsInbox', icon: AuditOutlined },
  { key: '/tasks', label: 'menu.tasks', icon: CheckSquareOutlined, perm: 'tasks:view' },
  {
    key: 'programs', label: 'menu.programs', icon: ProjectOutlined,
    children: [
      { key: '/programs', label: 'menu.programsList', perm: 'programs:view' },
      { key: '/projects', label: 'menu.projects', perm: 'programs:view' },
      { key: '/activities', label: 'menu.activities', perm: 'programs:view' },
      { key: '/project-risks', label: 'menu.risks', perm: 'programs:view' },
    ],
  },
  {
    key: 'hr', label: 'menu.hr', icon: TeamOutlined,
    children: [
      { key: '/hr/employees', label: 'menu.employees', perm: 'hr:view' },
      { key: '/hr/contracts', label: 'menu.contracts', perm: 'hr:view' },
      { key: '/hr/leave-requests', label: 'menu.leaveRequests', perm: 'hr:view' },
      { key: '/hr/attendance', label: 'menu.attendance', perm: 'hr:view' },
      { key: '/hr/performance-reviews', label: 'menu.performanceReviews', perm: 'hr:view' },
      { key: '/hr/trainings', label: 'menu.trainings', perm: 'hr:view' },
    ],
  },
  {
    key: 'finance', label: 'menu.finance', icon: DollarOutlined,
    children: [
      { key: '/finance/budgets', label: 'menu.budgets', perm: 'finance:view' },
      { key: '/finance/budget-lines', label: 'menu.budgetLines', perm: 'finance:view' },
      { key: '/finance/transactions', label: 'menu.transactions', perm: 'finance:view' },
      { key: '/finance/payments', label: 'menu.payments', perm: 'finance:view' },
      { key: '/finance/advances', label: 'menu.advances', perm: 'finance:view' },
    ],
  },
  {
    key: 'procurement', label: 'menu.procurement', icon: ShoppingCartOutlined,
    children: [
      { key: '/procurement/purchase-requests', label: 'menu.purchaseRequests', perm: 'procurement:view' },
      { key: '/procurement/quotations', label: 'menu.quotations', perm: 'procurement:view' },
      { key: '/procurement/purchase-orders', label: 'menu.purchaseOrders', perm: 'procurement:view' },
      { key: '/procurement/suppliers', label: 'menu.suppliers', perm: 'procurement:view' },
    ],
  },
  {
    key: 'inventory', label: 'menu.inventory', icon: InboxOutlined,
    children: [
      { key: '/inventory/items', label: 'menu.items', perm: 'inventory:view' },
      { key: '/inventory/movements', label: 'menu.movements', perm: 'inventory:view' },
      { key: '/inventory/assets', label: 'menu.assets', perm: 'inventory:view' },
    ],
  },
  {
    key: 'partners', label: 'menu.partners', icon: GlobalOutlined,
    children: [
      { key: '/partners/donors', label: 'menu.donors', perm: 'partners:view' },
      { key: '/partners/partners', label: 'menu.partnersList', perm: 'partners:view' },
      { key: '/partners/agreements', label: 'menu.agreements', perm: 'partners:view' },
    ],
  },
  { key: '/documents', label: 'menu.documents', icon: FolderOpenOutlined, perm: 'documents:view' },
  {
    key: 'meal', label: 'menu.meal', icon: LineChartOutlined,
    children: [
      { key: '/meal/indicators', label: 'menu.indicators', perm: 'meal:view' },
      { key: '/meal/indicator-results', label: 'menu.indicatorResults', perm: 'meal:view' },
      { key: '/meal/plans', label: 'menu.mealPlans', perm: 'meal:view' },
      { key: '/meal/visits', label: 'menu.visits', perm: 'meal:view' },
      { key: '/meal/evaluations', label: 'menu.evaluations', perm: 'meal:view' },
    ],
  },
  {
    key: 'psea', label: 'menu.psea', icon: SafetyOutlined,
    children: [
      { key: '/psea/complaints', label: 'menu.complaints', perm: 'psea:view' },
      { key: '/psea/cases', label: 'menu.cases', perm: 'psea:view' },
      { key: '/psea/referrals', label: 'menu.referrals', perm: 'psea:view' },
      { key: '/psea/stats', label: 'menu.pseaStats', perm: 'psea:view' },
    ],
  },
  {
    key: 'meetings', label: 'menu.meetings', icon: CalendarOutlined,
    children: [
      { key: '/meetings', label: 'menu.meetingsList', perm: 'meetings:view' },
      { key: '/meetings/decisions', label: 'menu.decisions', perm: 'meetings:view' },
    ],
  },
  { key: '/reports', label: 'menu.reports', icon: BarChartOutlined, perm: 'reports:view' },
  {
    key: 'admin', label: 'menu.administration', icon: SettingOutlined,
    children: [
      { key: '/admin/users', label: 'menu.users', perm: 'users:view' },
      { key: '/admin/roles', label: 'menu.roles', perm: 'roles:view' },
      { key: '/admin/org-units', label: 'menu.orgUnits', perm: 'organization:view' },
      { key: '/admin/departments', label: 'menu.departments', perm: 'organization:view' },
      { key: '/admin/offices', label: 'menu.offices', perm: 'organization:view' },
      { key: '/admin/audit', label: 'menu.audit', perm: 'audit:view' },
      { key: '/admin/approval-workflows', label: 'menu.approvalWorkflows', perm: 'approvals:update' },
    ],
  },
];
