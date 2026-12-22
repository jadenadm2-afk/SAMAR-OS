'use strict';
/**
 * Reporting engine (SRD §11). Each report declares the permission it needs, bilingual
 * column titles, and a builder that respects the requesting user's data scope.
 */
const { Op, fn, col, literal } = require('sequelize');
const db = require('../models');
const { scopeWhere } = require('./resource.service');
const { statistics } = require('./psea.service');
const { buildDashboard } = require('./dashboard.service');

const c = (key, ar, en, extra = {}) => ({ key, ar, en, ...extra });

function dateFilter(field, { dateFrom, dateTo }) {
  if (!dateFrom && !dateTo) return {};
  const r = {};
  if (dateFrom) r[Op.gte] = dateFrom;
  if (dateTo) r[Op.lte] = dateTo;
  return { [field]: r };
}

const plain = (rows) => rows.map((r) => (r.toJSON ? r.toJSON() : r));

const REPORTS = {
  'admin-summary': {
    titleAr: 'التقرير الإداري: المكاتب والفروع',
    titleEn: 'Administrative report: offices & branches',
    permission: 'organization:view',
    columns: [
      c('code', 'الرمز', 'Code'),
      c('nameAr', 'المكتب', 'Office'),
      c('type', 'النوع', 'Type', { enum: 'officeType' }),
      c('governorate', 'المحافظة', 'Governorate', { enum: 'governorate' }),
      c('employees', 'الموظفون', 'Employees'),
      c('users', 'المستخدمون', 'Users'),
      c('projects', 'المشاريع', 'Projects'),
    ],
    async build() {
      const offices = await db.Office.findAll({ order: [['nameAr', 'ASC']] });
      const count = async (model, field) =>
        Object.fromEntries(
          (await model.findAll({ attributes: [field, [fn('COUNT', col('id')), 'n']], group: [field], raw: true })).map((r) => [r[field], Number(r.n)])
        );
      const [emp, usr, prj] = await Promise.all([count(db.Employee, 'officeId'), count(db.User, 'officeId'), count(db.Project, 'officeId')]);
      const rows = offices.map((o) => ({ ...o.toJSON(), employees: emp[o.id] || 0, users: usr[o.id] || 0, projects: prj[o.id] || 0 }));
      return {
        rows,
        summary: [
          { ar: 'عدد المكاتب', en: 'Offices', value: rows.length },
          { ar: 'إجمالي الموظفين', en: 'Total employees', value: rows.reduce((s, r) => s + r.employees, 0) },
        ],
      };
    },
  },

  'hr-employees': {
    titleAr: 'تقرير الموارد البشرية: الموظفون',
    titleEn: 'HR report: employees',
    permission: 'hr:view',
    columns: [
      c('employeeNumber', 'الرقم الوظيفي', 'Employee No.'),
      c('fullNameAr', 'الاسم', 'Name'),
      c('jobTitle', 'المسمى الوظيفي', 'Job title'),
      c('department.nameAr', 'الإدارة', 'Department'),
      c('office.nameAr', 'المكتب', 'Office'),
      c('gender', 'الجنس', 'Gender', { enum: 'gender' }),
      c('hireDate', 'تاريخ التعيين', 'Hire date'),
      c('status', 'الحالة', 'Status', { enum: 'employeeStatus' }),
    ],
    async build(user, f) {
      const where = { [Op.and]: [scopeWhere(user, { office: 'officeId', department: 'departmentId', own: ['userId'] }), f.status ? { status: f.status } : {}, f.officeId ? { officeId: f.officeId } : {}] };
      const rows = await db.Employee.findAll({
        where,
        attributes: ['id', 'employeeNumber', 'fullNameAr', 'fullNameEn', 'jobTitle', 'gender', 'hireDate', 'status'],
        include: [
          { model: db.Department, as: 'department', attributes: ['nameAr', 'nameEn'] },
          { model: db.Office, as: 'office', attributes: ['nameAr', 'nameEn'] },
        ],
        order: [['employeeNumber', 'ASC']],
      });
      const active = rows.filter((r) => r.status === 'active').length;
      const female = rows.filter((r) => r.gender === 'female').length;
      return {
        rows: plain(rows),
        summary: [
          { ar: 'إجمالي الموظفين', en: 'Total', value: rows.length },
          { ar: 'النشطون', en: 'Active', value: active },
          { ar: 'نسبة الإناث', en: 'Female ratio', value: rows.length ? `${Math.round((female / rows.length) * 100)}%` : '0%' },
        ],
      };
    },
  },

  'hr-leaves': {
    titleAr: 'تقرير الإجازات',
    titleEn: 'Leave report',
    permission: 'hr:view',
    columns: [
      c('employee.fullNameAr', 'الموظف', 'Employee'),
      c('type', 'النوع', 'Type', { enum: 'leaveType' }),
      c('startDate', 'من', 'From'),
      c('endDate', 'إلى', 'To'),
      c('days', 'الأيام', 'Days'),
      c('status', 'الحالة', 'Status', { enum: 'leaveStatus' }),
    ],
    async build(user, f) {
      const rows = await db.LeaveRequest.findAll({
        where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), dateFilter('startDate', f), f.status ? { status: f.status } : {}] },
        include: [{ model: db.Employee, as: 'employee', attributes: ['fullNameAr', 'fullNameEn'] }],
        order: [['startDate', 'DESC']],
      });
      const approvedDays = rows.filter((r) => r.status === 'approved').reduce((s, r) => s + r.days, 0);
      return { rows: plain(rows), summary: [{ ar: 'عدد الطلبات', en: 'Requests', value: rows.length }, { ar: 'أيام معتمدة', en: 'Approved days', value: approvedDays }] };
    },
  },

  'finance-budget-vs-actual': {
    titleAr: 'تقرير مقارنة الموازنة بالمصروف الفعلي',
    titleEn: 'Budget vs actual report',
    permission: 'finance:view',
    columns: [
      c('budget.code', 'الموازنة', 'Budget'),
      c('budget.project.code', 'المشروع', 'Project'),
      c('code', 'البند', 'Line'),
      c('description', 'الوصف', 'Description'),
      c('plannedAmount', 'المخطط', 'Planned', { type: 'money' }),
      c('spentAmount', 'المصروف الفعلي', 'Actual', { type: 'money' }),
      c('variance', 'الفرق', 'Variance', { type: 'money' }),
      c('burnRate', 'نسبة الصرف %', 'Burn rate %'),
    ],
    async build(user, f) {
      const budgetWhere = { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), f.projectId ? { projectId: f.projectId } : {}, f.fiscalYear ? { fiscalYear: f.fiscalYear } : {}, f.budgetId ? { id: f.budgetId } : {}] };
      const lines = await db.BudgetLine.findAll({
        include: [
          {
            model: db.Budget,
            as: 'budget',
            attributes: ['id', 'code', 'name', 'currency', 'fiscalYear'],
            where: budgetWhere,
            include: [{ model: db.Project, as: 'project', attributes: ['code', 'nameAr', 'nameEn'] }],
          },
        ],
        order: [[{ model: db.Budget, as: 'budget' }, 'code', 'ASC'], ['code', 'ASC']],
      });
      const rows = lines.map((l) => {
        const j = l.toJSON();
        return { ...j, variance: Math.round((j.plannedAmount - j.spentAmount) * 100) / 100, burnRate: j.plannedAmount ? Math.round((j.spentAmount / j.plannedAmount) * 1000) / 10 : 0 };
      });
      const planned = rows.reduce((s, r) => s + r.plannedAmount, 0);
      const spent = rows.reduce((s, r) => s + r.spentAmount, 0);
      return {
        rows,
        summary: [
          { ar: 'إجمالي المخطط', en: 'Total planned', value: planned },
          { ar: 'إجمالي المصروف', en: 'Total actual', value: spent },
          { ar: 'نسبة التنفيذ', en: 'Execution rate', value: planned ? `${Math.round((spent / planned) * 1000) / 10}%` : '0%' },
        ],
        chart: rows.slice(0, 30).map((r) => ({ name: r.code, planned: r.plannedAmount, actual: r.spentAmount })),
      };
    },
  },

  'finance-transactions': {
    titleAr: 'تقرير الإيرادات والمصروفات',
    titleEn: 'Income & expenditure report',
    permission: 'finance:view',
    columns: [
      c('reference', 'المرجع', 'Reference'),
      c('date', 'التاريخ', 'Date'),
      c('type', 'النوع', 'Type', { enum: 'transactionType' }),
      c('description', 'البيان', 'Description'),
      c('project.code', 'المشروع', 'Project'),
      c('amount', 'المبلغ', 'Amount', { type: 'money' }),
      c('currency', 'العملة', 'Currency'),
      c('status', 'الحالة', 'Status', { enum: 'transactionStatus' }),
    ],
    async build(user, f) {
      const rows = await db.Transaction.findAll({
        where: {
          [Op.and]: [
            scopeWhere(user, { office: 'officeId', own: ['createdById'] }),
            dateFilter('date', f),
            { status: f.status || 'approved' },
            f.projectId ? { projectId: f.projectId } : {},
            f.type ? { type: f.type } : {},
          ],
        },
        include: [{ model: db.Project, as: 'project', attributes: ['code', 'nameAr', 'nameEn'] }],
        order: [['date', 'ASC']],
      });
      const sum = (t) => rows.filter((r) => r.type === t).reduce((s, r) => s + r.amount * r.exchangeRate, 0);
      return {
        rows: plain(rows),
        summary: [
          { ar: 'إجمالي الإيرادات', en: 'Total income', value: sum('income') },
          { ar: 'إجمالي المصروفات', en: 'Total expenditure', value: sum('expense') },
          { ar: 'الرصيد', en: 'Net', value: sum('income') - sum('expense') },
        ],
      };
    },
  },

  'projects-status': {
    titleAr: 'تقرير حالة المشاريع',
    titleEn: 'Projects status report',
    permission: 'programs:view',
    columns: [
      c('code', 'الرمز', 'Code'),
      c('nameAr', 'المشروع', 'Project'),
      c('program.nameAr', 'البرنامج', 'Program'),
      c('donor.name', 'المانح', 'Donor'),
      c('startDate', 'البداية', 'Start'),
      c('endDate', 'النهاية', 'End'),
      c('budget', 'الميزانية', 'Budget', { type: 'money' }),
      c('progress', 'الإنجاز %', 'Progress %'),
      c('status', 'الحالة', 'Status', { enum: 'projectStatus' }),
    ],
    async build(user, f) {
      const rows = await db.Project.findAll({
        where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['managerId', 'createdById'] }), f.status ? { status: f.status } : {}, f.programId ? { programId: f.programId } : {}, f.donorId ? { donorId: f.donorId } : {}] },
        include: [
          { model: db.Program, as: 'program', attributes: ['code', 'nameAr', 'nameEn'] },
          { model: db.Donor, as: 'donor', attributes: ['name', 'nameAr'] },
        ],
        order: [['code', 'ASC']],
      });
      return {
        rows: plain(rows),
        summary: [
          { ar: 'عدد المشاريع', en: 'Projects', value: rows.length },
          { ar: 'إجمالي الميزانيات', en: 'Total budget', value: rows.reduce((s, r) => s + r.budget, 0) },
          { ar: 'متوسط الإنجاز', en: 'Average progress', value: rows.length ? `${Math.round(rows.reduce((s, r) => s + r.progress, 0) / rows.length)}%` : '0%' },
        ],
        chart: rows.map((r) => ({ name: r.code, progress: r.progress })),
      };
    },
  },

  'procurement-summary': {
    titleAr: 'تقرير المشتريات',
    titleEn: 'Procurement report',
    permission: 'procurement:view',
    columns: [
      c('reference', 'رقم أمر الشراء', 'PO No.'),
      c('orderDate', 'التاريخ', 'Date'),
      c('supplier.name', 'المورد', 'Supplier'),
      c('project.code', 'المشروع', 'Project'),
      c('totalAmount', 'القيمة', 'Amount', { type: 'money' }),
      c('currency', 'العملة', 'Currency'),
      c('status', 'الحالة', 'Status', { enum: 'purchaseOrderStatus' }),
    ],
    async build(user, f) {
      const where = { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), dateFilter('orderDate', f), f.supplierId ? { supplierId: f.supplierId } : {}] };
      const rows = await db.PurchaseOrder.findAll({
        where,
        include: [
          { model: db.Supplier, as: 'supplier', attributes: ['name'] },
          { model: db.Project, as: 'project', attributes: ['code'] },
        ],
        order: [['orderDate', 'DESC']],
      });
      const prs = await db.PurchaseRequest.count({ where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), dateFilter('createdAt', f)] } });
      const bySupplier = {};
      rows.filter((r) => r.status !== 'cancelled').forEach((r) => {
        const k = r.supplier ? r.supplier.name : '—';
        bySupplier[k] = (bySupplier[k] || 0) + r.totalAmount;
      });
      return {
        rows: plain(rows),
        summary: [
          { ar: 'طلبات الشراء', en: 'Purchase requests', value: prs },
          { ar: 'أوامر الشراء', en: 'Purchase orders', value: rows.length },
          { ar: 'إجمالي القيمة', en: 'Total value', value: rows.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.totalAmount, 0) },
        ],
        chart: Object.entries(bySupplier).map(([name, value]) => ({ name, value })),
      };
    },
  },

  'inventory-stock': {
    titleAr: 'تقرير المخزون',
    titleEn: 'Inventory stock report',
    permission: 'inventory:view',
    columns: [
      c('code', 'الرمز', 'Code'),
      c('nameAr', 'الصنف', 'Item'),
      c('category', 'الفئة', 'Category'),
      c('warehouse', 'المخزن', 'Warehouse'),
      c('quantity', 'الرصيد', 'Balance'),
      c('unit', 'الوحدة', 'Unit'),
      c('reorderLevel', 'حد الطلب', 'Reorder level'),
      c('stockValue', 'القيمة', 'Value', { type: 'money' }),
    ],
    async build(user, f) {
      const rows = await db.InventoryItem.findAll({
        where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), { isActive: true }, f.lowStock === 'true' ? { quantity: { [Op.lte]: col('reorderLevel') } } : {}] },
        order: [['code', 'ASC']],
      });
      const data = plain(rows).map((r) => ({ ...r, stockValue: r.unitCost ? Math.round(r.quantity * r.unitCost * 100) / 100 : 0 }));
      return {
        rows: data,
        summary: [
          { ar: 'عدد الأصناف', en: 'Items', value: data.length },
          { ar: 'أصناف تحت حد الطلب', en: 'Below reorder level', value: data.filter((r) => r.quantity <= r.reorderLevel).length },
          { ar: 'قيمة المخزون', en: 'Stock value', value: data.reduce((s, r) => s + r.stockValue, 0) },
        ],
      };
    },
  },

  'assets-register': {
    titleAr: 'سجل الأصول',
    titleEn: 'Assets register',
    permission: 'inventory:view',
    columns: [
      c('assetNumber', 'رقم الأصل', 'Asset No.'),
      c('name', 'الأصل', 'Asset'),
      c('category', 'الفئة', 'Category'),
      c('serialNumber', 'الرقم التسلسلي', 'Serial'),
      c('office.nameAr', 'المكتب', 'Office'),
      c('location', 'الموقع', 'Location'),
      c('custodian.fullNameAr', 'العهدة', 'Custodian'),
      c('purchaseCost', 'التكلفة', 'Cost', { type: 'money' }),
      c('condition', 'الحالة الفنية', 'Condition', { enum: 'assetCondition' }),
      c('status', 'الوضع', 'Status', { enum: 'assetStatus' }),
    ],
    async build(user, f) {
      const rows = await db.Asset.findAll({
        where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['createdById'] }), f.status ? { status: f.status } : {}, f.officeId ? { officeId: f.officeId } : {}] },
        include: [
          { model: db.Office, as: 'office', attributes: ['nameAr', 'nameEn'] },
          { model: db.Employee, as: 'custodian', attributes: ['fullNameAr', 'fullNameEn'] },
        ],
        order: [['assetNumber', 'ASC']],
      });
      return {
        rows: plain(rows),
        summary: [
          { ar: 'عدد الأصول', en: 'Assets', value: rows.length },
          { ar: 'إجمالي التكلفة', en: 'Total cost', value: rows.reduce((s, r) => s + (r.purchaseCost || 0), 0) },
        ],
      };
    },
  },

  'partners-agreements': {
    titleAr: 'تقرير الشركاء والمانحين والاتفاقيات',
    titleEn: 'Partners, donors & agreements report',
    permission: 'partners:view',
    columns: [
      c('reference', 'المرجع', 'Reference'),
      c('title', 'الاتفاقية', 'Agreement'),
      c('type', 'النوع', 'Type', { enum: 'agreementType' }),
      c('donor.name', 'المانح', 'Donor'),
      c('partner.name', 'الشريك', 'Partner'),
      c('startDate', 'البداية', 'Start'),
      c('endDate', 'النهاية', 'End'),
      c('amount', 'المبلغ', 'Amount', { type: 'money' }),
      c('nextReportDue', 'التقرير القادم', 'Next report'),
      c('status', 'الحالة', 'Status', { enum: 'agreementStatus' }),
    ],
    async build(user, f) {
      const rows = await db.Agreement.findAll({
        where: { [Op.and]: [f.status ? { status: f.status } : {}, f.donorId ? { donorId: f.donorId } : {}, f.type ? { type: f.type } : {}] },
        include: [
          { model: db.Donor, as: 'donor', attributes: ['name', 'nameAr'] },
          { model: db.Partner, as: 'partner', attributes: ['name', 'nameAr'] },
        ],
        order: [['endDate', 'ASC NULLS LAST']],
      });
      return {
        rows: plain(rows),
        summary: [
          { ar: 'عدد الاتفاقيات', en: 'Agreements', value: rows.length },
          { ar: 'إجمالي التمويل', en: 'Total funding', value: rows.filter((r) => r.type === 'grant').reduce((s, r) => s + (r.amount || 0), 0) },
        ],
      };
    },
  },

  'meal-indicators': {
    titleAr: 'تقرير المتابعة والتقييم: مؤشرات الأداء',
    titleEn: 'MEAL report: performance indicators',
    permission: 'meal:view',
    columns: [
      c('code', 'الرمز', 'Code'),
      c('nameAr', 'المؤشر', 'Indicator'),
      c('project.code', 'المشروع', 'Project'),
      c('type', 'النوع', 'Type', { enum: 'indicatorType' }),
      c('unit', 'الوحدة', 'Unit'),
      c('baseline', 'خط الأساس', 'Baseline'),
      c('target', 'المستهدف', 'Target'),
      c('actual', 'الفعلي', 'Actual'),
      c('achievement', 'نسبة الإنجاز %', 'Achievement %'),
    ],
    async build(user, f) {
      const rows = await db.Indicator.findAll({
        where: f.projectId ? { projectId: f.projectId } : {},
        include: [{ model: db.Project, as: 'project', attributes: ['code', 'nameAr', 'nameEn'] }],
        order: [['code', 'ASC']],
      });
      const data = plain(rows).map((r) => {
        const range = r.target - r.baseline;
        return { ...r, achievement: range ? Math.max(0, Math.round(((r.actual - r.baseline) / range) * 1000) / 10) : 0 };
      });
      return {
        rows: data,
        summary: [
          { ar: 'عدد المؤشرات', en: 'Indicators', value: data.length },
          { ar: 'متوسط الإنجاز', en: 'Average achievement', value: data.length ? `${Math.round(data.reduce((s, r) => s + Math.min(r.achievement, 150), 0) / data.length)}%` : '0%' },
        ],
        chart: data.map((r) => ({ name: r.code || r.nameAr.slice(0, 20), achievement: r.achievement })),
      };
    },
  },

  'tasks-performance': {
    titleAr: 'تقرير أداء المهام',
    titleEn: 'Task performance report',
    permission: 'tasks:view',
    columns: [
      c('assignee', 'المسؤول', 'Assignee'),
      c('total', 'الإجمالي', 'Total'),
      c('done', 'المنجزة', 'Done'),
      c('open', 'المفتوحة', 'Open'),
      c('overdue', 'المتأخرة', 'Overdue'),
      c('completionRate', 'نسبة الإنجاز %', 'Completion %'),
    ],
    async build(user, f) {
      const today = new Date().toISOString().slice(0, 10);
      const tasks = await db.Task.findAll({
        where: { [Op.and]: [scopeWhere(user, { office: 'officeId', own: ['assigneeId', 'createdById'] }), dateFilter('dueDate', f)] },
        include: [{ model: db.User, as: 'assignee', attributes: ['fullName'] }],
      });
      const map = {};
      tasks.forEach((t) => {
        const k = t.assignee ? t.assignee.fullName : '—';
        map[k] = map[k] || { assignee: k, total: 0, done: 0, open: 0, overdue: 0 };
        map[k].total += 1;
        if (t.status === 'done') map[k].done += 1;
        else if (t.status !== 'cancelled') {
          map[k].open += 1;
          if (t.dueDate && t.dueDate < today) map[k].overdue += 1;
        }
      });
      const rows = Object.values(map).map((r) => ({ ...r, completionRate: r.total ? Math.round((r.done / r.total) * 100) : 0 }));
      return { rows, summary: [{ ar: 'إجمالي المهام', en: 'Total tasks', value: tasks.length }] };
    },
  },

  'institutional-performance': {
    titleAr: 'تقرير الأداء المؤسسي',
    titleEn: 'Institutional performance report',
    permission: 'dashboard:view',
    columns: [c('indicator', 'المؤشر', 'Indicator'), c('value', 'القيمة', 'Value')],
    async build(user) {
      const d = await buildDashboard(user);
      const rows = [];
      const add = (ar, en, value) => value !== null && value !== undefined && rows.push({ indicatorAr: ar, indicatorEn: en, value });
      add('نسبة تنفيذ الموازنة %', 'Budget execution %', d.kpis.budgetExecution);
      add('متوسط إنجاز المشاريع %', 'Average project progress %', d.kpis.projectProgress);
      add('نسبة إنجاز المهام %', 'Task completion %', d.kpis.taskCompletion);
      add('متوسط تحقيق المؤشرات %', 'Indicator achievement %', d.kpis.indicatorAchievement);
      add('نسبة الوصول للمستفيدين %', 'Beneficiary reach %', d.kpis.beneficiaryReach);
      if (d.programs) add('المشاريع النشطة', 'Active projects', d.programs.activeProjects);
      if (d.hr) add('عدد الموظفين', 'Employees', d.hr.totalEmployees);
      if (d.finance) {
        add('الإيرادات (السنة الحالية)', 'Income (YTD)', d.finance.income);
        add('المصروفات (السنة الحالية)', 'Expenditure (YTD)', d.finance.expense);
      }
      if (d.tasks) add('المهام المتأخرة', 'Overdue tasks', d.tasks.overdue);
      return { rows, localizedKey: 'indicator' };
    },
  },

  'psea-statistics': {
    titleAr: 'التقرير الإحصائي للشكاوى (غير كاشف للهوية)',
    titleEn: 'Complaints statistics (anonymised)',
    permission: ['reports:psea_stats', 'psea:view'],
    columns: [c('dimension', 'البعد', 'Dimension'), c('key', 'الفئة', 'Category'), c('count', 'العدد', 'Count')],
    async build(user, f) {
      const s = await statistics(f);
      const rows = [];
      const dims = { byCategory: ['الفئة', 'Category', 'complaintCategory'], byStatus: ['الحالة', 'Status', 'complaintStatus'], byChannel: ['قناة الاستقبال', 'Channel', 'complaintChannel'], byGovernorate: ['المحافظة', 'Governorate', 'governorate'], byGender: ['الجنس', 'Gender', 'gender'], byAgeGroup: ['الفئة العمرية', 'Age group', 'ageGroup'], byMonth: ['الشهر', 'Month', null] };
      Object.entries(dims).forEach(([k, [ar, en, enumKey]]) => {
        (s[k] || []).forEach((r) => rows.push({ dimensionAr: ar, dimensionEn: en, key: r.key ?? 'unknown', enumKey, count: r.count === null ? '<3' : r.count }));
      });
      return {
        rows,
        localizedKey: 'dimension',
        summary: [
          { ar: 'إجمالي الشكاوى', en: 'Total complaints', value: s.total },
          { ar: 'حالات مفتوحة', en: 'Open cases', value: s.openCases },
          { ar: 'حالات مغلقة', en: 'Closed cases', value: s.closedCases },
        ],
        chart: s.byCategory.map((r) => ({ name: r.key, value: r.count })),
      };
    },
  },
};

function canRun(user, report) {
  const perms = Array.isArray(report.permission) ? report.permission : [report.permission];
  return user.can('reports:view') && perms.some((p) => user.can(p));
}

function available(user) {
  return Object.entries(REPORTS)
    .filter(([, r]) => canRun(user, r))
    .map(([key, r]) => ({ key, titleAr: r.titleAr, titleEn: r.titleEn }));
}

module.exports = { REPORTS, canRun, available };
