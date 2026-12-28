'use strict';
/**
 * Central catalogue of permission modules, actions and default system roles.
 * Permission keys follow the pattern `<module>:<action>`.
 */

const STANDARD = ['view', 'create', 'update', 'delete', 'export'];

const MODULES = {
  dashboard: { ar: 'لوحة التحكم', en: 'Dashboard', actions: ['view'] },
  users: { ar: 'المستخدمون', en: 'Users', actions: [...STANDARD] },
  roles: { ar: 'الأدوار والصلاحيات', en: 'Roles & Permissions', actions: ['view', 'create', 'update', 'delete'] },
  organization: { ar: 'الهيكل التنظيمي', en: 'Organization Structure', actions: [...STANDARD] },
  hr: { ar: 'الموارد البشرية', en: 'Human Resources', actions: [...STANDARD, 'approve'] },
  payroll: { ar: 'الرواتب والبيانات البنكية', en: 'Payroll & Bank Data', actions: ['view', 'update'] },
  selfservice: { ar: 'الخدمة الذاتية للموظف', en: 'Employee Self-Service', actions: ['view', 'create'] },
  programs: { ar: 'البرامج والمشاريع', en: 'Programs & Projects', actions: [...STANDARD, 'approve'] },
  finance: { ar: 'الإدارة المالية', en: 'Finance', actions: [...STANDARD, 'approve'] },
  procurement: { ar: 'المشتريات', en: 'Procurement', actions: [...STANDARD, 'approve'] },
  inventory: { ar: 'المخازن والأصول', en: 'Inventory & Assets', actions: [...STANDARD, 'approve'] },
  partners: { ar: 'الشركاء والمانحون', en: 'Partners & Donors', actions: [...STANDARD] },
  documents: { ar: 'الوثائق والأرشيف', en: 'Documents & Archive', actions: [...STANDARD, 'approve'] },
  meal: { ar: 'المتابعة والتقييم', en: 'MEAL', actions: [...STANDARD, 'approve'] },
  psea: {
    ar: 'الحماية والشكاوى',
    en: 'PSEA & Safeguarding',
    actions: [...STANDARD, 'approve', 'view_identity', 'manage_access'],
  },
  meetings: { ar: 'الاجتماعات والقرارات', en: 'Meetings & Decisions', actions: [...STANDARD] },
  tasks: { ar: 'المهام', en: 'Tasks', actions: [...STANDARD] },
  reports: { ar: 'التقارير', en: 'Reports', actions: ['view', 'export', 'psea_stats'] },
  approvals: { ar: 'محرك الموافقات', en: 'Approval Workflows', actions: ['view', 'update'] },
  audit: { ar: 'سجل التدقيق', en: 'Audit Logs', actions: ['view', 'export'] },
};

const ACTION_LABELS = {
  view: { ar: 'عرض', en: 'View' },
  create: { ar: 'إضافة', en: 'Create' },
  update: { ar: 'تعديل', en: 'Update' },
  delete: { ar: 'حذف', en: 'Delete' },
  approve: { ar: 'اعتماد', en: 'Approve' },
  export: { ar: 'تصدير', en: 'Export' },
  view_identity: { ar: 'الاطلاع على هوية المشتكي', en: 'View complainant identity' },
  manage_access: { ar: 'إدارة صلاحيات الحماية', en: 'Manage PSEA access' },
  psea_stats: { ar: 'إحصائيات الشكاوى (غير كاشفة)', en: 'Anonymous complaint statistics' },
};

function allPermissionKeys() {
  const keys = [];
  Object.entries(MODULES).forEach(([mod, def]) => def.actions.forEach((a) => keys.push(`${mod}:${a}`)));
  return keys;
}

/** Expand shorthand: 'finance:*' => all finance actions; 'finance:view,create' => listed. */
function expand(list) {
  const out = new Set();
  list.forEach((entry) => {
    const [mod, acts] = entry.split(':');
    const def = MODULES[mod];
    if (!def) throw new Error(`Unknown permission module: ${mod}`);
    const actions = acts === '*' ? def.actions : acts.split(',');
    actions.forEach((a) => {
      if (!def.actions.includes(a)) throw new Error(`Unknown action ${a} for module ${mod}`);
      out.add(`${mod}:${a}`);
    });
  });
  return [...out];
}

const PSEA_PERMISSION_PREFIX = 'psea:';

/**
 * Default system roles (SRD §4). dataScope: all | office | department | own.
 * clearanceLevel controls document confidentiality access (1=public … 4=restricted).
 */
const DEFAULT_ROLES = [
  {
    key: 'board',
    nameAr: 'مجلس الإدارة',
    nameEn: 'Board of Directors',
    dataScope: 'all',
    clearanceLevel: 3,
    permissions: expand([
      'dashboard:view', 'programs:view', 'finance:view', 'partners:view', 'meal:view',
      'documents:view', 'meetings:view,create,update', 'tasks:view', 'reports:view,export,psea_stats',
      'organization:view', 'hr:view',
    ]),
  },
  {
    key: 'executive_director',
    nameAr: 'المدير التنفيذي',
    nameEn: 'Executive Director',
    dataScope: 'all',
    clearanceLevel: 4,
    permissions: expand([
      'dashboard:view', 'users:view,update', 'roles:view', 'organization:*', 'hr:*', 'payroll:view',
      'programs:*', 'finance:*', 'procurement:*', 'inventory:*', 'partners:*', 'documents:*', 'meal:*',
      'meetings:*', 'tasks:*', 'reports:*', 'audit:view', 'psea:manage_access', 'approvals:*',
    ]),
  },
  {
    key: 'programs_manager',
    nameAr: 'مدير البرامج والمشاريع',
    nameEn: 'Programs & Projects Manager',
    dataScope: 'all',
    clearanceLevel: 3,
    permissions: expand([
      'dashboard:view', 'organization:view', 'programs:*', 'meal:view,create,update,export', 'tasks:*',
      'documents:view,create,update,export', 'partners:view,create,update,export', 'finance:view',
      'procurement:view,create', 'inventory:view', 'meetings:*', 'reports:view,export', 'hr:view',
    ]),
  },
  {
    key: 'finance_manager',
    nameAr: 'المدير المالي',
    nameEn: 'Finance Manager',
    dataScope: 'all',
    clearanceLevel: 3,
    permissions: expand([
      'dashboard:view', 'organization:view', 'finance:*', 'procurement:view,approve,export', 'inventory:view,export',
      'programs:view', 'partners:view', 'payroll:view', 'hr:view', 'documents:view,create,update,export',
      'tasks:view,create,update', 'meetings:view', 'reports:view,export',
    ]),
  },
  {
    key: 'hr_manager',
    nameAr: 'مدير الموارد البشرية',
    nameEn: 'HR Manager',
    dataScope: 'all',
    clearanceLevel: 3,
    permissions: expand([
      'dashboard:view', 'organization:view', 'users:view', 'hr:*', 'payroll:*', 'programs:view',
      'documents:view,create,update,export', 'tasks:view,create,update', 'meetings:view', 'reports:view,export',
    ]),
  },
  {
    key: 'operations_manager',
    nameAr: 'مدير العمليات',
    nameEn: 'Operations Manager',
    dataScope: 'all',
    clearanceLevel: 3,
    permissions: expand([
      'dashboard:view', 'organization:view', 'procurement:*', 'inventory:*', 'programs:view', 'finance:view',
      'partners:view', 'documents:view,create,update,export', 'tasks:*', 'meetings:*', 'reports:view,export', 'hr:view',
    ]),
  },
  {
    key: 'meal_officer',
    nameAr: 'مسؤول المتابعة والتقييم',
    nameEn: 'MEAL Officer',
    dataScope: 'all',
    clearanceLevel: 2,
    permissions: expand([
      'dashboard:view', 'meal:view,create,update,export', 'programs:view', 'documents:view,create',
      'tasks:view,create,update', 'meetings:view', 'reports:view,export',
    ]),
  },
  {
    key: 'procurement_officer',
    nameAr: 'مسؤول المشتريات',
    nameEn: 'Procurement Officer',
    dataScope: 'office',
    clearanceLevel: 2,
    permissions: expand([
      'dashboard:view', 'procurement:view,create,update,export', 'inventory:view,create,update', 'partners:view',
      'programs:view', 'documents:view,create', 'tasks:view,create,update', 'reports:view',
    ]),
  },
  {
    key: 'office_manager',
    nameAr: 'مدير المكتب / الفرع',
    nameEn: 'Office / Branch Manager',
    dataScope: 'office',
    clearanceLevel: 2,
    permissions: expand([
      'dashboard:view', 'organization:view', 'hr:view,create,update,approve', 'programs:view,update',
      'finance:view,create', 'procurement:view,create', 'inventory:view,create,update', 'documents:view,create,update',
      'meal:view', 'meetings:*', 'tasks:*', 'reports:view,export', 'selfservice:*',
    ]),
  },
  {
    key: 'employee',
    nameAr: 'موظف',
    nameEn: 'Employee',
    dataScope: 'own',
    clearanceLevel: 1,
    permissions: expand(['dashboard:view', 'selfservice:*', 'tasks:view,create,update', 'documents:view', 'meetings:view']),
  },
  {
    key: 'psea_focal_point',
    nameAr: 'مسؤول الحماية وPSEA',
    nameEn: 'PSEA & Safeguarding Focal Point',
    dataScope: 'all',
    clearanceLevel: 2,
    permissions: expand(['dashboard:view', 'psea:*', 'reports:view,psea_stats', 'tasks:view,create,update', 'documents:view']),
  },
  {
    key: 'system_admin',
    nameAr: 'مسؤول النظام',
    nameEn: 'System Administrator',
    dataScope: 'all',
    clearanceLevel: 1,
    // Deliberately NO psea:* and NO payroll:* (SRD §4).
    permissions: expand(['dashboard:view', 'users:*', 'roles:*', 'organization:*', 'audit:*', 'approvals:update']),
  },
];

module.exports = {
  MODULES,
  ACTION_LABELS,
  DEFAULT_ROLES,
  PSEA_PERMISSION_PREFIX,
  allPermissionKeys,
  expand,
};
