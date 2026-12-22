'use strict';
const crypto = require('crypto');
const config = require('../config');

let cachedKey = null;
function getKey() {
  if (cachedKey) return cachedKey;
  const raw = config.dataEncryptionKey;
  if (raw) {
    const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
    if (buf.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)');
    cachedKey = buf;
  } else {
    // Development / test only (production requires DATA_ENCRYPTION_KEY - see config).
    cachedKey = crypto.createHash('sha256').update(`samar-dev-key:${config.jwt.accessSecret}`).digest();
  }
  return cachedKey;
}

/** AES-256-GCM. Output format: v1:<iv b64>:<tag b64>:<ciphertext b64> */
function encrypt(plain) {
  if (plain === null || plain === undefined || plain === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}

function decrypt(payload) {
  if (!payload) return null;
  const [v, ivB64, tagB64, dataB64] = String(payload).split(':');
  if (v !== 'v1') return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
  } catch (e) {
    return null;
  }
}

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');

module.exports = { encrypt, decrypt, sha256, randomToken };
