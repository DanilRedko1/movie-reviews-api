import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { z, ZodError } from 'zod';
import { getInput, validate } from '../../src/middleware/validate';

function makeApp() {
  const errors: unknown[] = [];
  const app = express();
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      body: z.strictObject({ name: z.string().trim().min(1) }),
      params: z.strictObject({ id: z.string().toLowerCase().regex(/^[0-9a-f]{24}$/) }),
      query: z.strictObject({ page: z.coerce.number().int().min(1).default(1) }),
    }),
    (_req, res) => {
      res.json({
        body: getInput(res, 'body'),
        params: getInput(res, 'params'),
        query: getInput(res, 'query'),
      });
    },
  );
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    void _next;
    errors.push(err);
    res.status(400).json({ error: 'invalid' });
  };
  app.use(onError);
  return { app, errors };
}

const id = 'A'.repeat(24);

describe('validate', () => {
  it('stores the parsed and normalised body on res.locals.input', async () => {
    const { app } = makeApp();
    const res = await request(app).post(`/items/${id}`).send({ name: '  Alien  ' });
    expect(res.status).toBe(200);
    expect(res.body.body).toEqual({ name: 'Alien' });
  });

  it('validates params and query too, although req.query is read-only in Express 5', async () => {
    const { app } = makeApp();
    const res = await request(app).post(`/items/${id}?page=3`).send({ name: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.params).toEqual({ id: 'a'.repeat(24) });
    expect(res.body.query).toEqual({ page: 3 });
  });

  it('applies query defaults', async () => {
    const { app } = makeApp();
    const res = await request(app).post(`/items/${id}`).send({ name: 'x' });
    expect(res.body.query).toEqual({ page: 1 });
  });

  it('passes a ZodError to next on invalid input', async () => {
    const { app, errors } = makeApp();
    const res = await request(app).post(`/items/${id}`).send({ name: '   ' });
    expect(res.status).toBe(400);
    expect(errors[0]).toBeInstanceOf(ZodError);
  });

  it('rejects an unknown key in a strict schema', async () => {
    const { app, errors } = makeApp();
    const res = await request(app).post(`/items/${id}`).send({ name: 'x', role: 'admin' });
    expect(res.status).toBe(400);
    expect(errors[0]).toBeInstanceOf(ZodError);
  });

  it('rejects an unknown query key, including operator-style keys', async () => {
    const { app, errors } = makeApp();
    const res = await request(app).post(`/items/${id}?q[$ne]=x`).send({ name: 'x' });
    expect(res.status).toBe(400);
    expect(errors[0]).toBeInstanceOf(ZodError);
  });
});
