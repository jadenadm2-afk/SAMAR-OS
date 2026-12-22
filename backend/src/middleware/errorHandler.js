'use strict';
const { ZodError } = require('zod');
const { ValidationError, UniqueConstraintError, ForeignKeyConstraintError, DatabaseError } = require('sequelize');
const multer = require('multer');
const config = require('../config');
const { AppError } = require('../utils/errors');

function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof ZodError) {
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      },
    });
  }
  if (err instanceof UniqueConstraintError) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE',
        message: 'A record with the same unique value already exists',
        details: (err.errors || []).map((e) => ({ field: e.path, message: e.message })),
      },
    });
  }
  if (err instanceof ValidationError) {
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: (err.errors || []).map((e) => ({ field: e.path, message: e.message })),
      },
    });
  }
  if (err instanceof ForeignKeyConstraintError) {
    return res.status(409).json({
      error: { code: 'REFERENCE_ERROR', message: 'The record is referenced by, or references, a missing/related record' },
    });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: err.message } });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed JSON body' } });
  }
  if (err instanceof DatabaseError && /invalid input syntax for type uuid/.test(err.message)) {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Invalid identifier' } });
  }
  console.error('[error]', err);
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: config.isProd ? 'Internal server error' : err.message },
  });
}

module.exports = { notFound, errorHandler };
