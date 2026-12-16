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
  const e = (err ?? {}) as { type?: unknown; status?: unknown; statusCode?: unknown };
  if (e.type === 'entity.too.large') {
    return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
  }
  if (e.type === 'entity.parse.failed') {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Malformed JSON body' };
  }
  const http = [e.status, e.statusCode].find((s) => typeof s === 'number' && s >= 400 && s <= 499);
  if (http !== undefined) {
    return { status: 400, code: 'VALIDATION_ERROR', message: 'Malformed request' };
  }
  if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
    return { status: 409, code: 'CONFLICT', message: 'Resource already exists' };
  }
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
      details: Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })),
    };
  }
  console.error(err);
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const { status, code, message, details } = mapError(err);
  res.status(status).json({ error: { code, message, ...(details && { details }) } });
};
