'use strict';
/**
 * Development / demo seeder: creates sample offices, departments, users across roles,
 * programs, projects, budgets, transactions, inventory, donors, indicators, and tasks.
 * Skipped automatically in production (SRD §16.11).
 */
module.exports = {
  async up() {
    const config = require('../config');
    if (config.isProd) return;
    const db = require('../models');
    const { hashPassword } = require('../services/auth.service');

    if ((await db.Office.count()) > 0) return; // idempotent

    const hq = await db.Office.create({ code: 'HQ-ADN', nameAr: 'المقر الرئيسي - عدن', nameEn: 'Headquarters - Aden', type: 'headquarters', governorate: 'aden', city: 'عدن' });
    const taiz = await db.Office.create({ code: 'FO-TAZ', nameAr: 'المكتب الميداني - تعز', nameEn: 'Field Office - Taiz', type: 'field_office', governorate: 'taiz', city: 'تعز' });
    const hadramaut = await db.Office.create({ code: 'FO-HDM', nameAr: 'المكتب الميداني - حضرموت', nameEn: 'Field Office - Hadramaut', type: 'field_office', governorate: 'hadramaut', city: 'المكلا' });

    const unitExec = await db.OrganizationUnit.create({ code: 'EXEC', nameAr: 'الإدارة التنفيذية', nameEn: 'Executive Office', type: 'executive' });
    const deptProg = await db.Department.create({ code: 'PRG', nameAr: 'إدارة البرامج والمشاريع', nameEn: 'Programs & Projects', organizationUnitId: unitExec.id });
    const deptFin = await db.Department.create({ code: 'FIN', nameAr: 'الإدارة المالية', nameEn: 'Finance', organizationUnitId: unitExec.id });
    const deptHr = await db.Department.create({ code: 'HR', nameAr: 'الموارد البشرية', nameEn: 'Human Resources', organizationUnitId: unitExec.id });
    const deptOps = await db.Department.create({ code: 'OPS', nameAr: 'العمليات والمشتريات', nameEn: 'Operations & Procurement', organizationUnitId: unitExec.id });

    const passHash = await hashPassword('Samar@2026');
    const makeUser = async (fullName, email, roleKey, office, dept) => {
      const [u] = await db.User.findOrCreate({
        where: { email },
        defaults: { fullName, email, passwordHash: passHash, officeId: office.id, departmentId: dept ? dept.id : null, locale: 'ar' },
      });
      const role = await db.Role.findOne({ where: { key: roleKey } });
      if (role) await u.addRole(role);
      return u;
    };

    const ed = await makeUser('أ. سمر العولقي', 'ed@samar.org', 'executive_director', hq, null);
    const pm = await makeUser('م. طارق الحالمي', 'programs@samar.org', 'programs_manager', hq, deptProg);
    const fm = await makeUser('أ. نادية السقاف', 'finance@samar.org', 'finance_manager', hq, deptFin);
    const hr = await makeUser('أ. خالد باوزير', 'hr@samar.org', 'hr_manager', hq, deptHr);
    const ops = await makeUser('أ. فهد الصبيحي', 'ops@samar.org', 'operations_manager', hq, deptOps);
    const psea = await makeUser('أ. هدى اليافعي', 'psea@samar.org', 'psea_focal_point', hq, null);
    const empUser = await makeUser('أ. عمر الشرجبي', 'employee@samar.org', 'employee', taiz, deptProg);

    await db.Employee.bulkCreate([
      { employeeNumber: 'EMP-001', fullNameAr: 'سمر العولقي', fullNameEn: 'Samar Al-Awlaqi', gender: 'female', jobTitle: 'المدير التنفيذي', departmentId: deptProg.id, officeId: hq.id, userId: ed.id, hireDate: '2022-01-10', basicSalary: 2200, salaryCurrency: 'USD', status: 'active' },
      { employeeNumber: 'EMP-002', fullNameAr: 'طارق الحالمي', fullNameEn: 'Tariq Al-Halmi', gender: 'male', jobTitle: 'مدير البرامج والمشاريع', departmentId: deptProg.id, officeId: hq.id, userId: pm.id, hireDate: '2022-06-01', basicSalary: 1650, salaryCurrency: 'USD', status: 'active' },
      { employeeNumber: 'EMP-003', fullNameAr: 'نادية السقاف', fullNameEn: 'Nadia Al-Saqqaf', gender: 'female', jobTitle: 'المدير المالي', departmentId: deptFin.id, officeId: hq.id, userId: fm.id, hireDate: '2023-02-15', basicSalary: 1600, salaryCurrency: 'USD', status: 'active' },
      { employeeNumber: 'EMP-004', fullNameAr: 'عمر الشرجبي', fullNameEn: 'Omar Al-Sharjabi', gender: 'male', jobTitle: 'منسق ميداني', departmentId: deptProg.id, officeId: taiz.id, userId: empUser.id, hireDate: '2024-03-01', basicSalary: 900, salaryCurrency: 'USD', status: 'active' },
    ]);

    const donor1 = await db.Donor.create({ name: 'UNEP', nameAr: 'برنامج الأمم المتحدة للبيئة', type: 'un_agency', country: 'Kenya', contactPerson: 'Dr. M. Hassan', email: 'grants@unep.example', status: 'active' });
    const donor2 = await db.Donor.create({ name: 'Yemen Humanitarian Fund', nameAr: 'صندوق التمويل الإنساني لليمن', type: 'un_agency', country: 'Yemen', status: 'active' });
    const partner1 = await db.Partner.create({ name: 'Green Future Youth', nameAr: 'مؤسسة شباب المستقبل الأخضر', type: 'local_ngo', sector: 'environment', governorate: 'taiz', status: 'active' });

    const prog1 = await db.Program.create({ code: 'PRG-ENV', nameAr: 'برنامج الاستدامة البيئية والطاقة النظيفة', nameEn: 'Environmental Sustainability & Clean Energy', sector: 'environment', managerId: pm.id, startDate: '2026-01-01', endDate: '2027-12-31', status: 'active' });
    const prog2 = await db.Program.create({ code: 'PRG-WSH', nameAr: 'برنامج المياه والإصحاح البيئي', nameEn: 'WASH Program', sector: 'water_sanitation', managerId: pm.id, startDate: '2026-01-01', endDate: '2026-12-31', status: 'active' });

    const proj1 = await db.Project.create({
      code: 'SMR-2026-01', nameAr: 'تشجير المناطق المتأثرة بالتصحر والطاقة الشمسية', nameEn: 'Reforestation & Solar Irrigation',
      programId: prog1.id, donorId: donor1.id, officeId: taiz.id, managerId: pm.id, sector: 'environment', governorates: ['taiz', 'lahj'],
      startDate: '2026-01-15', endDate: '2026-12-15', budget: 250000, currency: 'USD', beneficiariesTarget: 4500, beneficiariesReached: 2900, progress: 65, status: 'active',
    });
    const proj2 = await db.Project.create({
      code: 'SMR-2026-02', nameAr: 'تأهيل شبكات المياه الريفية بالطاقة الشمسية', nameEn: 'Solar Rural Water Rehabilitation',
      programId: prog2.id, donorId: donor2.id, officeId: hadramaut.id, managerId: pm.id, sector: 'water_sanitation', governorates: ['hadramaut'],
      startDate: '2026-03-01', endDate: '2026-11-30', budget: 180000, currency: 'USD', beneficiariesTarget: 6000, beneficiariesReached: 4800, progress: 80, status: 'active',
    });

    await db.Activity.bulkCreate([
      { projectId: proj1.id, code: 'ACT-1.1', nameAr: 'توزيع 15,000 شتلة مقاومة للجفاف', nameEn: 'Distribute 15,000 drought-resistant seedlings', responsibleId: empUser.id, startDate: '2026-02-01', endDate: '2026-06-30', progress: 90, status: 'in_progress' },
      { projectId: proj1.id, code: 'ACT-1.2', nameAr: 'تركيب 20 منظومة ري بالطاقة الشمسية', nameEn: 'Install 20 solar irrigation systems', responsibleId: pm.id, startDate: '2026-04-01', endDate: '2026-10-30', progress: 40, status: 'in_progress' },
      { projectId: proj2.id, code: 'ACT-2.1', nameAr: 'تأهيل 6 آبار مياه ريفية', nameEn: 'Rehabilitate 6 rural water wells', responsibleId: pm.id, startDate: '2026-03-15', endDate: '2026-09-30', progress: 80, status: 'in_progress' },
    ]);

    await db.Agreement.create({
      reference: 'AGR-2026-001', title: 'اتفاقية منحة مشروع التشجير والطاقة الشمسية', type: 'grant',
      donorId: donor1.id, partnerId: partner1.id, projectId: proj1.id, startDate: '2026-01-01', endDate: '2026-12-31',
      amount: 250000, currency: 'USD', status: 'active', nextReportDue: '2026-12-30',
    });

    const b1 = await db.Budget.create({ code: 'BDG-2026-01', name: 'موازنة مشروع التشجير والطاقة الشمسية', type: 'project', fiscalYear: 2026, projectId: proj1.id, officeId: hq.id, currency: 'USD', totalAmount: 250000, status: 'approved', approvedById: ed.id, approvedAt: new Date(), createdById: fm.id });
    const l1 = await db.BudgetLine.create({ budgetId: b1.id, code: '1.1', category: 'Personnel', description: 'رواتب فريق المشروع', plannedAmount: 70000, spentAmount: 42000 });
    const l2 = await db.BudgetLine.create({ budgetId: b1.id, code: '2.1', category: 'Activities', description: 'شراء الشتلات ومنظومات الطاقة الشمسية', plannedAmount: 180000, spentAmount: 98000 });

    await db.Transaction.bulkCreate([
      { reference: 'INC-2026-00001', type: 'income', date: '2026-01-20', amount: 150000, currency: 'USD', description: 'الدفعة الأولى من منحة UNEP', projectId: proj1.id, donorId: donor1.id, officeId: hq.id, status: 'approved', createdById: fm.id, approvedById: ed.id, approvedAt: new Date() },
      { reference: 'INC-2026-00002', type: 'income', date: '2026-03-10', amount: 120000, currency: 'USD', description: 'الدفعة الأولى من منحة المياه', projectId: proj2.id, donorId: donor2.id, officeId: hq.id, status: 'approved', createdById: fm.id, approvedById: ed.id, approvedAt: new Date() },
      { reference: 'EXP-2026-00001', type: 'expense', date: '2026-02-28', amount: 42000, currency: 'USD', description: 'رواتب فريق المشروع - الربع الأول والثاني', projectId: proj1.id, budgetLineId: l1.id, officeId: hq.id, status: 'approved', createdById: fm.id, approvedById: ed.id, approvedAt: new Date() },
      { reference: 'EXP-2026-00002', type: 'expense', date: '2026-05-15', amount: 98000, currency: 'USD', description: 'توريد منظومات الري بالطاقة الشمسية', projectId: proj1.id, budgetLineId: l2.id, officeId: hq.id, status: 'approved', createdById: fm.id, approvedById: ed.id, approvedAt: new Date() },
    ]);

    await db.Supplier.create({ name: 'شركة الطاقة الخضراء للتوريدات', category: 'الطاقة الشمسية', contactPerson: 'أ. صالح المنصوري', phone: '777112233', rating: 4.6, status: 'active' });
    await db.InventoryItem.create({ code: 'INV-001', nameAr: 'لوح طاقة شمسية 550 واط', nameEn: 'Solar Panel 550W', category: 'طاقة', unit: 'لوح', quantity: 34, reorderLevel: 10, unitCost: 145, warehouse: 'مخزن عدن الرئيسي', officeId: hq.id });
    await db.InventoryItem.create({ code: 'INV-002', nameAr: 'شتلات سدر وأكاسيا', nameEn: 'Sidr & Acacia Seedlings', category: 'زراعة', unit: 'شتلة', quantity: 80, reorderLevel: 100, unitCost: 2.5, warehouse: 'مشتل تعز', officeId: taiz.id });
    await db.Asset.create({ assetNumber: 'AST-2026-001', name: 'سيارة دفع رباعي - تويوتا هايلكس', category: 'مركبات', serialNumber: 'VIN-99887766', officeId: hq.id, location: 'المقر الرئيسي - عدن', purchaseCost: 34000, currency: 'USD', condition: 'good', status: 'in_use' });

    await db.Indicator.bulkCreate([
      { code: 'IND-01', nameAr: 'عدد الأشجار المزروعة والمستدامة', nameEn: 'Number of trees planted and sustained', projectId: proj1.id, type: 'output', unit: 'شجرة', baseline: 0, target: 15000, actual: 12400, frequency: 'quarterly', responsibleId: pm.id },
      { code: 'IND-02', nameAr: 'عدد المستفيدين من المياه النظيفة', nameEn: 'Beneficiaries with clean water access', projectId: proj2.id, type: 'outcome', unit: 'مستفيد', baseline: 0, target: 6000, actual: 4800, frequency: 'quarterly', responsibleId: pm.id },
    ]);

    await db.Task.bulkCreate([
      { title: 'إعداد التقرير الربعي للجهة المانحة UNEP', projectId: proj1.id, assigneeId: pm.id, officeId: hq.id, priority: 'high', dueDate: '2026-12-28', status: 'in_progress', progress: 60, createdById: ed.id },
      { title: 'مراجعة عروض أسعار مضخات المياه', projectId: proj2.id, assigneeId: ops.id, officeId: hq.id, priority: 'medium', dueDate: '2026-12-26', status: 'todo', progress: 10, createdById: ed.id },
      { title: 'تحديث خطة التدريب السنوية للموظفين', assigneeId: hr.id, officeId: hq.id, priority: 'medium', dueDate: '2026-12-30', status: 'in_progress', progress: 40, createdById: ed.id },
    ]);

    await db.Meeting.create({
      title: 'اجتماع الإدارة التنفيذية الشهري', type: 'management', scheduledAt: new Date(Date.now() + 3 * 86400000),
      durationMinutes: 90, location: 'قاعة الاجتماعات - المقر الرئيسي', organizerId: ed.id, officeId: hq.id,
      participants: [ed.id, pm.id, fm.id, hr.id, ops.id, psea.id], agenda: 'مراجعة أداء المشاريع، تنفيذ الموازنة، خطة الربع الأول', status: 'scheduled',
    });
  },

  async down() {},
};
