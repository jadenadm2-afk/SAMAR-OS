'use strict';

class AppError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code || 'ERROR';
    this.details = details;
  }
}

module.exports = {
  AppError,
  badRequest: (msg = 'Bad request', details) => new AppError(400, msg, 'BAD_REQUEST', details),
  validation: (details) => new AppError(422, 'Validation failed', 'VALIDATION_ERROR', details),
  unauthorized: (msg = 'Authentication required') => new AppError(401, msg, 'UNAUTHORIZED'),
  forbidden: (msg = 'You do not have permission to perform this action') => new AppError(403, msg, 'FORBIDDEN'),
  notFound: (msg = 'Resource not found') => new AppError(404, msg, 'NOT_FOUND'),
  conflict: (msg = 'Conflict', details) => new AppError(409, msg, 'CONFLICT', details),
};
