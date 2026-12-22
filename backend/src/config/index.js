'use strict';
const path = require('path');
const fs = require('fs');

// Load .env from backend/ first, then from repository root (whichever exists).
const dotenv = require('dotenv');
[path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../.env')].forEach((p) => {
  if (fs.existsSync(p)) dotenv.config({ path: p });
});

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test';

function required(name, fallback) {
  const value = process.env[name];
  if (value && value.trim() !== '') return value;
  if (isProd) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return fallback;
}

const config = {
  env,
  isProd,
  isTest,
  port: parseInt(process.env.PORT || '4000', 10),
  appName: 'SAMAR OS',
  databaseUrl: required(
    isTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL',
    isTest
      ? 'postgres://postgres:postgres@localhost:5433/samar_os_test'
      : 'postgres://postgres:postgres@localhost:5432/samar_os'
  ),
  dbSsl: (process.env.DB_SSL || 'false') === 'true',
  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-only-access-secret-change-me'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-change-me'),
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS || '7', 10),
  },
  // 32-byte key (hex or base64) used to encrypt sensitive PSEA fields at rest.
  dataEncryptionKey: required('DATA_ENCRYPTION_KEY', ''),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads')),
  maxUploadMb: parseInt(process.env.MAX_UPLOAD_MB || '20', 10),
  security: {
    maxFailedLogins: parseInt(process.env.MAX_FAILED_LOGINS || '5', 10),
    lockMinutes: parseInt(process.env.LOCK_MINUTES || '15', 10),
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || (isTest ? '4' : '12'), 10),
    passwordMinLength: 10,
  },
  finance: {
    // Segregation of duties: creator of a financial record cannot approve it.
    enforceSod: (process.env.FINANCE_ENFORCE_SOD || 'true') === 'true',
  },
  scheduler: {
    enabled: (process.env.SCHEDULER_ENABLED || (isTest ? 'false' : 'true')) === 'true',
    intervalMinutes: parseInt(process.env.SCHEDULER_INTERVAL_MINUTES || '60', 10),
  },
  serveFrontend: (process.env.SERVE_FRONTEND || 'false') === 'true',
  frontendDist: path.resolve(__dirname, '../../../frontend/dist'),
};

module.exports = config;
