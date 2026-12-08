import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../src/errors/AppError';
import { errorHandler } from '../../src/middleware/errorHandler';

function run(err: unknown) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = { status, headersSent: false } as unknown as Response;
  const next = jest.fn() as unknown as NextFunction;
  errorHandler(err, {} as Request, res, next);
  return { status: status.mock.calls[0]?.[0] as number, body: json.mock.calls[0]?.[0], next };
}

describe('errorHandler', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => consoleError.mockRestore());

  it('maps AppError to its status, code, message and details', () => {
    const { status, body } = run(new AppError(403, 'FORBIDDEN', 'Nope', [{ path: 'a', message: 'b' }]));
    expect(status).toBe(403);
    expect(body).toEqual({
      error: { code: 'FORBIDDEN', message: 'Nope', details: [{ path: 'a', message: 'b' }] },
    });
  });

  it('omits details when an AppError has none', () => {
    const { body } = run(new AppError(404, 'NOT_FOUND', 'Missing'));
    expect(body).toEqual({ error: { code: 'NOT_FOUND', message: 'Missing' } });
  });

  it('maps ZodError to 400 VALIDATION_ERROR with dotted paths', () => {
    const parsed = z.object({ a: z.object({ b: z.number() }) }).safeParse({ a: { b: 'x' } });
    const { status, body } = run(parsed.error);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toEqual([{ path: 'a.b', message: expect.any(String) }]);
  });

  it('maps body-parser too-large to 413 PAYLOAD_TOO_LARGE', () => {
    const { status, body } = run(Object.assign(new Error('too large'), { type: 'entity.too.large', status: 413 }));
    expect(status).toBe(413);
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('maps body-parser malformed JSON to 400 VALIDATION_ERROR', () => {
    const { status, body } = run(Object.assign(new SyntaxError('bad json'), { type: 'entity.parse.failed', status: 400 }));
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each(['status', 'statusCode'])('maps a framework 4xx error carrying %s to 400 Malformed request without logging', (key) => {
    const { status, body } = run(Object.assign(new Error('Failed to decode param'), { [key]: 400 }));
    expect(status).toBe(400);
    expect(body).toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Malformed request' } });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('maps a Mongo duplicate key (11000) to 409 CONFLICT', () => {
    const { status, body } = run(new mongoose.mongo.MongoServerError({ code: 11000, message: 'E11000 dup' }));
    expect(status).toBe(409);
    expect(body.error.code).toBe('CONFLICT');
  });

  it('maps a Mongoose CastError to 400 VALIDATION_ERROR', () => {
    const { status, body } = run(new mongoose.Error.CastError('ObjectId', 'abc', '_id'));
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('maps a Mongoose ValidationError to 400 VALIDATION_ERROR', () => {
    const { status, body } = run(new mongoose.Error.ValidationError());
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('maps a DocumentNotFoundError (update racing a delete) to 404 NOT_FOUND', () => {
    const { status, body } = run(new mongoose.Error.DocumentNotFoundError({ _id: 'x' }));
    expect(status).toBe(404);
    expect(body).toEqual({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
  });

  it('maps anything else to a generic 500 and never leaks the message', () => {
    const { status, body } = run(new Error('secret db password'));
    expect(status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toContain('secret db password');
    expect(consoleError).toHaveBeenCalled();
  });

  it('delegates to next when headers were already sent', () => {
    const next = jest.fn();
    const res = { headersSent: true } as unknown as Response;
    const err = new Error('late');
    errorHandler(err, {} as Request, res, next as unknown as NextFunction);
    expect(next).toHaveBeenCalledWith(err);
  });
});
