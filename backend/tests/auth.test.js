'use strict';
const { app, db, request, createUser, api, PASSWORD } = require('./helpers');

afterAll(() => db.sequelize.close());

describe('Authentication', () => {
  test('health endpoint reports database ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('ok');
  });

  test('login returns access token, user context and httpOnly refresh cookie', async () => {
    const { token, cookies } = await createUser(['employee']);
    expect(token).toBeTruthy();
    expect(cookies.join(';')).toMatch(/samar_rt=.*HttpOnly/i);
    const me = await api(token).get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.permissions).toContain('selfservice:view');
    expect(me.body.user.dataScope).toBe('own');
  });

  test('rejects wrong password with generic message', async () => {
    const { email } = await createUser(['employee']);
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Wrong@Pass999' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  test('locks the account after repeated failures', async () => {
    const { email } = await createUser(['employee']);
    for (let i = 0; i < 5; i += 1) {
      await request(app).post('/api/auth/login').send({ email, password: 'Wrong@Pass999' });
    }
    const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(423);
  });

  test('requires a token for protected routes', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });

  test('refresh rotates the token and detects reuse', async () => {
    const { cookies } = await createUser(['employee']);
    const first = await request(app).post('/api/auth/refresh').set('Cookie', cookies);
    expect(first.status).toBe(200);
    expect(first.body.accessToken).toBeTruthy();
    // Re-using the old (rotated) cookie must fail and revoke all sessions
    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', cookies);
    expect(reuse.status).toBe(401);
    const newer = await request(app).post('/api/auth/refresh').set('Cookie', first.headers['set-cookie']);
    expect(newer.status).toBe(401);
  });

  test('enforces password policy on change', async () => {
    const { token } = await createUser(['employee']);
    const weak = await api(token).post('/api/auth/change-password', { currentPassword: PASSWORD, newPassword: 'short' });
    expect(weak.status).toBe(422);
    const ok = await api(token).post('/api/auth/change-password', { currentPassword: PASSWORD, newPassword: 'NewStrong@Pass2026' });
    expect(ok.status).toBe(200);
  });

  test('writes audit log entries for login', async () => {
    const { user } = await createUser(['employee']);
    const count = await db.AuditLog.count({ where: { userId: user.id, action: 'auth.login' } });
    expect(count).toBe(1);
  });
});
