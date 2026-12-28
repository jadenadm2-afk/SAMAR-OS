'use strict';
const { createUser, api, db } = require('./helpers');
const approvals = require('../src/services/approval.service');

const today = () => new Date().toISOString().slice(0, 10);
let admin; let requester; let hr; let fin; let temp;

async function newRequest(entityId, amount = 100) {
  const res = await api(requester.token).post('/api/approvals', { entityType: 'test_flow', entityId, title: `Req ${entityId}`, amount });
  expect(res.status).toBe(201);
  return res.body.data;
}

beforeAll(async () => {
  await approvals.ensureDefaultWorkflows();
  admin = await createUser(['executive_director']);
  requester = await createUser(['employee']);
  hr = await createUser(['hr_manager']);
  fin = await createUser(['finance_manager']);
  temp = await createUser(['employee']);
  const res = await api(admin.token).post('/api/approvals/workflows', {
    key: 'test_flow', nameAr: 'اختبار', nameEn: 'Test flow',
    steps: [
      { nameAr: 'الموارد', nameEn: 'HR', approverType: 'role', approverRef: 'hr_manager' },
      { nameAr: 'المالية', nameEn: 'Finance', approverType: 'role', approverRef: 'finance_manager' },
      { nameAr: 'كبار المبالغ', nameEn: 'High value', approverType: 'role', approverRef: 'executive_director', minAmount: 1000 },
    ],
  });
  expect(res.status).toBe(201);
});

describe('Approval engine', () => {
  test('requires configured workflow', async () => {
    const res = await api(requester.token).post('/api/approvals', { entityType: 'nope', entityId: '1', title: 'x' });
    expect(res.status).toBe(422);
  });

  test('sequential approval: no stage skipping, amount-based stages, history kept', async () => {
    const r = await newRequest('seq-1', 100);
    expect(r.steps).toHaveLength(2); // high-value stage not applicable

    // Finance cannot act on the HR stage (cannot skip)
    expect((await api(fin.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(403);
    // HR approves stage 1
    expect((await api(hr.token).post(`/api/approvals/${r.id}/approve`, { comment: 'ok' })).status).toBe(200);
    // HR is not the stage-2 approver
    expect((await api(hr.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(403);
    const done = await api(fin.token).post(`/api/approvals/${r.id}/approve`);
    expect(done.body.data.status).toBe('approved');

    const detail = await api(requester.token).get(`/api/approvals/${r.id}`);
    expect(detail.body.data.actions.map((a) => a.action)).toEqual(['submit', 'approve', 'approve']);
    // finished requests can't be acted on
    expect((await api(fin.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(409);
  });

  test('high amount adds the extra stage', async () => {
    const r = await newRequest('seq-big', 5000);
    expect(r.steps).toHaveLength(3);
  });

  test('segregation of duties: requester cannot approve own request', async () => {
    const own = await createUser(['hr_manager']);
    const res = await api(own.token).post('/api/approvals', { entityType: 'test_flow', entityId: 'sod-1', title: 'Mine', amount: 10 });
    expect(res.status).toBe(201);
    expect((await api(own.token).post(`/api/approvals/${res.body.data.id}/approve`)).status).toBe(403);
    const inbox = await api(own.token).get('/api/approvals/inbox');
    expect(inbox.body.data.find((x) => x.id === res.body.data.id)).toBeUndefined();
  });

  test('reject needs a reason; return + resubmit restarts the flow', async () => {
    const r = await newRequest('ret-1');
    expect((await api(hr.token).post(`/api/approvals/${r.id}/return`, {})).status).toBe(400);
    expect((await api(hr.token).post(`/api/approvals/${r.id}/return`, { comment: 'fix the amount' })).status).toBe(200);
    expect((await api(hr.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(409);
    expect((await api(hr.token).post(`/api/approvals/${r.id}/resubmit`)).status).toBe(403);
    const re = await api(requester.token).post(`/api/approvals/${r.id}/resubmit`, { amount: 200 });
    expect(re.body.data.status).toBe('pending');
    expect(re.body.data.currentStep).toBe(0);
    const rej = await api(hr.token).post(`/api/approvals/${r.id}/reject`, { comment: 'not eligible' });
    expect(rej.body.data.status).toBe('rejected');
  });

  test('duplicate open request for same record is refused; cancel works', async () => {
    const r = await newRequest('dup-1');
    const dup = await api(requester.token).post('/api/approvals', { entityType: 'test_flow', entityId: 'dup-1', title: 'again' });
    expect(dup.status).toBe(409);
    expect((await api(hr.token).post(`/api/approvals/${r.id}/cancel`)).status).toBe(403);
    const c = await api(requester.token).post(`/api/approvals/${r.id}/cancel`);
    expect(c.body.data.status).toBe('cancelled');
  });

  test('standing delegation lets a delegate act, and is recorded', async () => {
    const r = await newRequest('del-1');
    expect((await api(temp.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(403);
    const d = await api(hr.token).post('/api/approvals/delegations', { toUserId: temp.user.id, startDate: today(), endDate: today() });
    expect(d.status).toBe(201);
    expect((await api(temp.token).get('/api/approvals/inbox')).body.data.some((x) => x.id === r.id)).toBe(true);
    expect((await api(temp.token).post(`/api/approvals/${r.id}/approve`)).status).toBe(200);
    const detail = await api(admin.token).get(`/api/approvals/${r.id}`);
    const act = detail.body.data.actions.find((a) => a.action === 'approve');
    expect(act.onBehalfOf.id).toBe(hr.user.id);
    // revoke
    await api(hr.token).del(`/api/approvals/delegations/${d.body.data.id}`);
  });

  test('workflow management requires approvals:update', async () => {
    const res = await api(requester.token).post('/api/approvals/workflows', {
      key: 'hack', nameAr: 'x', nameEn: 'x', steps: [{ nameAr: 'a', nameEn: 'a', approverType: 'role', approverRef: 'employee' }],
    });
    expect(res.status).toBe(403);
    const bad = await api(admin.token).post('/api/approvals/workflows', {
      key: 'bad_ref', nameAr: 'x', nameEn: 'x', steps: [{ nameAr: 'a', nameEn: 'a', approverType: 'role', approverRef: 'no_such_role' }],
    });
    expect(bad.status).toBe(400);
  });

  test('outsiders cannot read a request', async () => {
    const r = await newRequest('priv-1');
    const stranger = await createUser(['meal_officer']);
    expect((await api(stranger.token).get(`/api/approvals/${r.id}`)).status).toBe(404);
  });
});

afterAll(async () => { await db.sequelize.close(); });
