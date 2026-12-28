'use strict';
const { createUser, api, db, request, app } = require('./helpers');

// 1x1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
let ed; let emp;

beforeAll(async () => {
  ed = await createUser(['executive_director']);
  emp = await db.Employee.create({ employeeNumber: `E${Date.now()}`, fullNameAr: 'موظف اختبار', fullNameEn: 'Test Employee' });
});
afterAll(() => db.sequelize.close());

describe('Organization structure', () => {
  test('bootstrap creates the standard structure once; chart exposes offices and tree', async () => {
    await db.OrganizationUnit.destroy({ where: {}, force: true });
    const first = await api(ed.token).post('/api/organization/structure/bootstrap');
    expect(first.status).toBe(201);
    expect((await api(ed.token).post('/api/organization/structure/bootstrap')).status).toBe(400);
    const chart = await api(ed.token).get('/api/organization/chart');
    expect(chart.status).toBe(200);
    expect(chart.body.roots).toHaveLength(1);
    expect(chart.body.roots[0].type).toBe('general_assembly');
    expect(Array.isArray(chart.body.offices)).toBe(true);
    const exec = chart.body.roots[0].children[0].children[0];
    expect(exec.type).toBe('executive');
    expect(exec.children.filter((c) => c.type === 'directorate')).toHaveLength(8);
  });

  test('circular hierarchy is rejected', async () => {
    const chart = await api(ed.token).get('/api/organization/chart');
    const ga = chart.body.roots[0];
    const exec = ga.children[0].children[0];
    const res = await request(app).put(`/api/organization/units/${ga.id}`).set('Authorization', `Bearer ${ed.token}`).send({ parentId: exec.id });
    expect(res.status).toBe(400);
  });

  test('assigning a manager shows the employee on the chart; photo upload validates content', async () => {
    const chart = await api(ed.token).get('/api/organization/chart');
    const exec = chart.body.roots[0].children[0].children[0];
    const upd = await request(app).put(`/api/organization/units/${exec.id}`).set('Authorization', `Bearer ${ed.token}`).send({ managerEmployeeId: emp.id });
    expect(upd.status).toBe(200);

    const bad = await request(app).post(`/api/organization/employees/${emp.id}/photo`).set('Authorization', `Bearer ${ed.token}`)
      .attach('photo', Buffer.from('not an image at all, just text'), 'x.png');
    expect(bad.status).toBe(400);
    const ok = await request(app).post(`/api/organization/employees/${emp.id}/photo`).set('Authorization', `Bearer ${ed.token}`)
      .attach('photo', PNG, 'photo.png');
    expect(ok.status).toBe(200);
    expect(ok.body.hasPhoto).toBe(true);

    const got = await request(app).get(`/api/organization/employees/${emp.id}/photo`).set('Authorization', `Bearer ${ed.token}`);
    expect(got.status).toBe(200);
    expect(got.headers['content-type']).toMatch(/image\/png/);
    expect((await request(app).get(`/api/organization/employees/${emp.id}/photo`)).status).toBe(401);

    const after = await api(ed.token).get('/api/organization/chart');
    const mgr = after.body.roots[0].children[0].children[0].manager;
    expect(mgr.id).toBe(emp.id);
    expect(mgr.hasPhoto).toBe(true);
    expect(mgr.photoPath).toBeUndefined();
  });

  test('users without hr:update cannot change someone else\'s photo', async () => {
    const other = await createUser(['employee']);
    const res = await request(app).delete(`/api/organization/employees/${emp.id}/photo`).set('Authorization', `Bearer ${other.token}`);
    expect(res.status).toBe(403);
  });
});
