'use strict';
const request = require('supertest');
const { createApp } = require('../src/app');
const db = require('../src/models');
const { hashPassword } = require('../src/services/auth.service');

const app = createApp();
const PASSWORD = 'Test@Pass12345';
let counter = 0;

async function createOffice(name = 'Office') {
  counter += 1;
  return db.Office.create({ nameAr: `${name} ${counter}`, nameEn: `${name} ${counter}`, code: `OF${Date.now()}${counter}` });
}

/** Create a user with the given role keys and return { user, token, agent }. */
async function createUser(roleKeys, extra = {}) {
  counter += 1;
  const email = `user${Date.now()}_${counter}@test.samar.org`;
  const user = await db.User.create({
    fullName: `Test User ${counter}`,
    email,
    passwordHash: await hashPassword(PASSWORD),
    ...extra,
  });
  const roles = await db.Role.findAll({ where: { key: roleKeys } });
  await user.setRoles(roles);
  const res = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { user, token: res.body.accessToken, email, cookies: res.headers['set-cookie'] };
}

const api = (token) => ({
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url, body) => request(app).post(url).set('Authorization', `Bearer ${token}`).send(body || {}),
  put: (url, body) => request(app).put(url).set('Authorization', `Bearer ${token}`).send(body || {}),
  del: (url) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
});

module.exports = { app, db, request, createUser, createOffice, api, PASSWORD };
