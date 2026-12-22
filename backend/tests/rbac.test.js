'use strict';
const { db, createUser, createOffice, api } = require('./helpers');

afterAll(() => db.sequelize.close());

describe('RBAC & data scope', () => {
  test('employee cannot access finance or user management', async () => {
    const { token } = await createUser(['employee']);
    expect((await api(token).get('/api/finance/transactions')).status).toBe(403);
    expect((await api(token).get('/api/users')).status).toBe(403);
    expect((await api(token).get('/api/dashboard')).status).toBe(200);
  });

  test('system administrator has no PSEA access by default', async () => {
    const { token } = await createUser(['system_admin']);
    expect((await api(token).get('/api/psea/complaints')).status).toBe(403);
    expect((await api(token).get('/api/psea/cases')).status).toBe(403);
    expect((await api(token).get('/api/users')).status).toBe(200);
  });

  test('system administrator cannot grant PSEA roles; executive director can', async () => {
    const admin = await createUser(['system_admin']);
    const ed = await createUser(['executive_director']);
    const pseaRole = await db.Role.findOne({ where: { key: 'psea_focal_point' } });
    const body = { fullName: 'Focal Point', email: `focal${Date.now()}@test.samar.org`, password: 'Focal@Pass2026', roleIds: [pseaRole.id] };
    const denied = await api(admin.token).post('/api/users', body);
    expect(denied.status).toBe(403);
    // Admin creates the account without PSEA roles...
    const created = await api(admin.token).post('/api/users', { ...body, roleIds: [] });
    expect(created.status).toBe(201);
    const uid = created.body.data.id;
    // ...but cannot grant the PSEA role
    expect((await api(admin.token).put(`/api/users/${uid}`, { roleIds: [pseaRole.id] })).status).toBe(403);
    // Executive Director (psea:manage_access) can
    const granted = await api(ed.token).put(`/api/users/${uid}`, { roleIds: [pseaRole.id] });
    expect(granted.status).toBe(200);
    expect(granted.body.data.roles.map((r) => r.key)).toContain('psea_focal_point');
  });

  test('admin cannot add PSEA permissions to a role', async () => {
    const admin = await createUser(['system_admin']);
    const res = await api(admin.token).post('/api/roles', {
      key: `custom_${Date.now()}`,
      nameAr: 'دور مخصص',
      nameEn: 'Custom role',
      dataScope: 'all',
      clearanceLevel: 1,
      permissions: ['psea:view'],
    });
    expect(res.status).toBe(403);
  });

  test('users cannot change their own roles', async () => {
    const admin = await createUser(['system_admin']);
    const role = await db.Role.findOne({ where: { key: 'finance_manager' } });
    const res = await api(admin.token).put(`/api/users/${admin.user.id}`, { roleIds: [role.id] });
    expect(res.status).toBe(403);
  });

  test('office-scoped users only see their office records', async () => {
    const officeA = await createOffice('A');
    const officeB = await createOffice('B');
    const pm = await createUser(['programs_manager']);
    const p1 = await api(pm.token).post('/api/projects', { code: `PA${Date.now()}`, nameAr: 'مشروع أ', officeId: officeA.id });
    const p2 = await api(pm.token).post('/api/projects', { code: `PB${Date.now()}`, nameAr: 'مشروع ب', officeId: officeB.id });
    expect(p1.status).toBe(201);
    expect(p2.status).toBe(201);

    const om = await createUser(['office_manager'], { officeId: officeA.id });
    const list = await api(om.token).get('/api/projects?pageSize=200');
    expect(list.status).toBe(200);
    const ids = list.body.data.map((p) => p.id);
    expect(ids).toContain(p1.body.data.id);
    expect(ids).not.toContain(p2.body.data.id);
    expect((await api(om.token).get(`/api/projects/${p2.body.data.id}`)).status).toBe(404);
  });

  test('payroll fields are hidden without payroll:view', async () => {
    const hr = await createUser(['hr_manager']);
    const created = await api(hr.token).post('/api/hr/employees', {
      employeeNumber: `E${Date.now()}`,
      fullNameAr: 'موظف اختبار',
      basicSalary: 900,
      bankAccount: '123456',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.basicSalary).toBe(900);
    const ops = await createUser(['operations_manager']); // hr:view but no payroll:view
    const view = await api(ops.token).get(`/api/hr/employees/${created.body.data.id}`);
    expect(view.status).toBe(200);
    expect(view.body.data.basicSalary).toBeUndefined();
    expect(view.body.data.bankAccount).toBeUndefined();
  });

  test('validation errors return 422 with field details', async () => {
    const pm = await createUser(['programs_manager']);
    const res = await api(pm.token).post('/api/projects', { nameAr: 'بدون رمز', progress: 150 });
    expect(res.status).toBe(422);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toContain('code');
  });
});
