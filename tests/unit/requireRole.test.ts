import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../src/errors/AppError';
import { requireRole } from '../../src/middleware/requireRole';

function run(user?: { id: string; role: 'user' | 'admin' }): jest.Mock {
  const next = jest.fn();
  requireRole('admin')({ user } as Request, {} as Response, next as unknown as NextFunction);
  return next;
}

describe('requireRole', () => {
  it('calls next() with no error for an admin', () => {
    expect(run({ id: 'a', role: 'admin' })).toHaveBeenCalledWith();
  });

  it('answers 403 FORBIDDEN for a normal user', () => {
    const err = run({ id: 'a', role: 'user' }).mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect([err.status, err.code, err.message]).toEqual([403, 'FORBIDDEN', 'Admin role required']);
  });

  it('answers 401 UNAUTHENTICATED when req.user is missing', () => {
    const err = run().mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect([err.status, err.code]).toEqual([401, 'UNAUTHENTICATED']);
  });
});
