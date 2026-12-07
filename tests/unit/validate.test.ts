import type { NextFunction, Request, Response } from 'express';
import { ZodError, z } from 'zod';
import { getInput, validate } from '../../src/middleware/validate';

function run(
  middleware: ReturnType<typeof validate>,
  req: Partial<Request>,
): { res: Response; next: jest.Mock } {
  const res = { locals: {} } as Response;
  const next = jest.fn();
  middleware(req as Request, res, next as unknown as NextFunction);
  return { res, next };
}

const body = z.object({ title: z.string() }).strict();
const params = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/) }).strict();
const query = z.object({ page: z.coerce.number().int().default(1) }).strict();

describe('validate', () => {
  it('stores parsed body, params and query on res.locals.input', () => {
    const { res, next } = run(validate({ body, params, query }), {
      body: { title: 'Heat' },
      params: { id: 'a'.repeat(24) },
      query: {},
    });
    expect(next).toHaveBeenCalledWith();
    expect(getInput<{ page: number }>(res, 'query')).toEqual({ page: 1 });
    expect(getInput<{ title: string }>(res, 'body')).toEqual({ title: 'Heat' });
    expect(getInput<{ id: string }>(res, 'params')).toEqual({ id: 'a'.repeat(24) });
  });

  it('rejects an unknown field in a strict body schema', () => {
    const { next } = run(validate({ body }), { body: { title: 'Heat', role: 'admin' } });
    expect(next.mock.calls[0][0]).toBeInstanceOf(ZodError);
  });

  it('rejects a bad param', () => {
    const { next } = run(validate({ params }), { params: { id: 'nope' } });
    expect(next.mock.calls[0][0]).toBeInstanceOf(ZodError);
  });

  it('does not touch parts that have no schema', () => {
    const { res } = run(validate({ body }), { body: { title: 'x' } });
    expect(getInput(res, 'query')).toBeUndefined();
  });
});
