import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../src/errors/AppError';
import { errorHandler } from '../../src/middleware/errorHandler';

function run(err: unknown, headersSent = false) {
  const res = {
    headersSent,
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const next = jest.fn();
  errorHandler(err, {} as Request, res as unknown as Response, next as NextFunction);
  return { res, next };
}

describe('errorHandler', () => {
  let errorSpy: jest.SpyInstance;
  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => errorSpy.mockRestore());

  it('passes an AppError through', () => {
    const details = [{ path: 'a', message: 'bad' }];
    const { res } = run(new AppError(403, 'FORBIDDEN', 'Nope', details));
    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: { code: 'FORBIDDEN', message: 'Nope', details } });
  });

  it('maps a ZodError to 400 with dotted paths', () => {
    const parsed = z.object({ a: z.object({ b: z.string() }) }).safeParse({ a: { b: 1 } });
    if (parsed.success) throw new Error('expected failure');
    const { res } = run(parsed.error);
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: [{ path: 'a.b' }] },
    });
  });

  it('maps entity.too.large to 413', () => {
    const { res } = run(Object.assign(new Error('x'), { type: 'entity.too.large', status: 413 }));
    expect(res.statusCode).toBe(413);
    expect((res.body as { error: { code: string } }).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('maps entity.parse.failed to 400 Malformed JSON body', () => {
    const { res } = run(Object.assign(new Error('x'), { type: 'entity.parse.failed', status: 400 }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body' } });
  });

  it.each(['status', 'statusCode'])('maps a 4xx %s to 400 Malformed request', (prop) => {
    const { res } = run(Object.assign(new Error('x'), { [prop]: 431 }));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR', message: 'Malformed request' } });
  });

  it('maps a duplicate key error to 409', () => {
    const { res } = run(new mongoose.mongo.MongoServerError({ message: 'dup', code: 11000 }));
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Resource already exists' } });
  });

  it('maps DocumentNotFoundError to 404', () => {
    const { res } = run(new mongoose.Error.DocumentNotFoundError('{}'));
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
  });

  it('maps CastError to 400 naming the path', () => {
    const { res } = run(new mongoose.Error.CastError('ObjectId', 'zzz', 'movie'));
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR', message: 'Invalid value for movie' } });
  });

  it('maps a Mongoose ValidationError to 400 with details from err.errors', () => {
    const err = new mongoose.Error.ValidationError();
    err.addError('title', new mongoose.Error.ValidatorError({ path: 'title', message: 'Title is required' }));
    const { res } = run(err);
    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ path: 'title', message: 'Title is required' }] },
    });
  });

  it('hides the message of unknown errors and logs them', () => {
    const { res } = run(new Error('secret db password'));
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } });
    expect(JSON.stringify(res.body)).not.toContain('secret');
    expect(errorSpy).toHaveBeenCalled();
  });

  it('calls next(err) when headers were already sent', () => {
    const err = new Error('late');
    const { res, next } = run(err, true);
    expect(next).toHaveBeenCalledWith(err);
    expect(res.body).toBeUndefined();
  });

  it('omits details when there are none', () => {
    const { res } = run(new AppError(404, 'NOT_FOUND', 'Gone'));
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Gone' } });
    expect(res.body as object).not.toHaveProperty('error.details');
  });
});
