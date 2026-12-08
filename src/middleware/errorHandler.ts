import type { ErrorRequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError, type ErrorCode, type ErrorDetail } from '../errors/AppError';

interface Mapped {
  status: number;
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[];
}

function mapError(err: unknown): Mapped {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  const type = (err as { type?: unknown } | null)?.type;
  if (type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }
  if (type === 'entity.parse.failed') {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Malformed JSON body' };
  }
  // http-errors raised by Express/body-parser (bad URL encoding, unsupported charset, ...).
  const { status, statusCode } = (err ?? {}) as { status?: unknown; statusCode?: unknown };
  const httpStatus = status ?? statusCode;
  if (typeof httpStatus === 'number' && httpStatus >= 400 && httpStatus < 500) {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Malformed request' };
  }
  if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
    return { status: 409, code: 'CONFLICT', message: 'Resource already exists' };
  }
  // save() on a document that was deleted after it was loaded.
  if (err instanceof mongoose.Error.DocumentNotFoundError) {
    return { status: 404, code: 'NOT_FOUND', message: 'Resource not found' };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'VALIDATION_ERROR', message: `Invalid value for ${err.path}` };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: Object.values(err.errors).map((e) => ({ path: e.path, message: e.message })),
    };
  }
  console.error(err);
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}

// Express recognises an error handler by its four-argument signature.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) return _next(err);
  const { status, code, message, details } = mapError(err);
  res.status(status).json({ error: { code, message, ...(details && { details }) } });
};
