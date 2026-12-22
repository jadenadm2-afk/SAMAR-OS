'use strict';
const { app, db, request, createUser, api } = require('./helpers');

afterAll(() => db.sequelize.close());

describe('PSEA isolation & confidentiality', () => {
  let focal;
  let complaintId;

  beforeAll(async () => {
    focal = await createUser(['psea_focal_point']);
  });

  test('public complaint form accepts anonymous reports and returns a reference', async () => {
    const res = await request(app)
      .post('/api/public/complaints')
      .send({ category: 'misconduct', description: 'وصف تجريبي للشكوى المقدمة', isAnonymous: true, governorate: 'aden' });
    expect(res.status).toBe(201);
    expect(res.body.data.referenceCode).toMatch(/^SMR-[A-Z0-9]{10}$/);
    const status = await request(app).get(`/api/public/complaints/${res.body.data.referenceCode}`);
    expect(status.body.data.status).toBe('received');
  });

  test('honeypot field blocks bots', async () => {
    const res = await request(app)
      .post('/api/public/complaints')
      .send({ category: 'other', description: 'spam spam spam spam', website: 'http://spam' });
    expect(res.status).toBe(422);
  });

  test('identity and description are encrypted at rest', async () => {
    const res = await api(focal.token).post('/api/psea/complaints', {
      channel: 'hotline',
      category: 'sea',
      complainantName: 'Secret Name',
      complainantContact: '777000111',
      description: 'Sensitive details',
      isAnonymous: false,
    });
    expect(res.status).toBe(201);
    complaintId = res.body.data.id;
    expect(res.body.data.complainantNameEnc).toBeUndefined();
    const row = await db.Complaint.findByPk(complaintId, { raw: true });
    expect(row.complainantNameEnc).toMatch(/^v1:/);
    expect(row.complainantNameEnc).not.toContain('Secret');
    expect(row.descriptionEnc).not.toContain('Sensitive');
  });

  test('focal point (view_identity) sees decrypted identity; audit entries are sensitive', async () => {
    const res = await api(focal.token).get(`/api/psea/complaints/${complaintId}`);
    expect(res.status).toBe(200);
    expect(res.body.data.complainantName).toBe('Secret Name');
    expect(res.body.data.description).toBe('Sensitive details');
    const logs = await db.AuditLog.findAll({ where: { entity: 'Complaint', entityId: complaintId } });
    expect(logs.length).toBeGreaterThan(0);
    logs.forEach((l) => {
      expect(l.isSensitive).toBe(true);
      expect(JSON.stringify(l.changes || {})).not.toContain('Secret');
    });
  });

  test('other users including executive director cannot read complaints', async () => {
    const ed = await createUser(['executive_director']);
    expect((await api(ed.token).get(`/api/psea/complaints/${complaintId}`)).status).toBe(403);
    const admin = await createUser(['system_admin']);
    const audit = await api(admin.token).get(`/api/audit-logs?entity=Complaint&entityId=${complaintId}`);
    expect(audit.status).toBe(200);
    expect(audit.body.data).toHaveLength(0); // sensitive entries hidden from non-PSEA staff
  });

  test('cases are opened from complaints, notes are encrypted, closing closes complaint', async () => {
    const open = await api(focal.token).post(`/api/psea/complaints/${complaintId}/open-case`, {
      title: 'حالة اختبار',
      caseManagerId: focal.user.id,
      priority: 'high',
      summary: 'Confidential summary',
    });
    expect(open.status).toBe(201);
    const caseId = open.body.data.id;
    const action = await api(focal.token).post(`/api/psea/cases/${caseId}/actions`, { actionType: 'interview', notes: 'Private note' });
    expect(action.status).toBe(201);
    const raw = await db.CaseAction.findByPk(action.body.data.id, { raw: true });
    expect(raw.notesEnc).not.toContain('Private');
    const detail = await api(focal.token).get(`/api/psea/cases/${caseId}`);
    expect(detail.body.data.summary).toBe('Confidential summary');
    expect(detail.body.data.actions[0].notes).toBe('Private note');

    const noConsent = await api(focal.token).post('/api/psea/referrals', { caseId, referredTo: 'Clinic', serviceType: 'medical', referralDate: '2026-06-01' });
    expect(noConsent.status).toBe(422);

    const close = await api(focal.token).post(`/api/psea/cases/${caseId}/close`, { reason: 'تمت المعالجة' });
    expect(close.status).toBe(200);
    expect((await db.Complaint.findByPk(complaintId)).status).toBe('closed');
  });

  test('anonymised statistics are available to board via reports', async () => {
    const board = await createUser(['board']);
    const res = await api(board.token).get('/api/reports/psea-statistics');
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('Secret');
  });
});
