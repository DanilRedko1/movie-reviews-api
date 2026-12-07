import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import { loginResponseSchema, tokenPairSchema } from '../../src/schemas/auth.schema';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const app = createApp();
const body = { email: 'Ann@Example.com', name: 'Ann', password: 'correct horse' };

async function register(payload: object = body) {
  return request(app).post('/auth/register').send(payload);
}

async function login(email = 'ann@example.com', password = body.password) {
  return request(app).post('/auth/login').send({ email, password });
}

async function registerAndLogin() {
  await register();
  return (await login()).body as { accessToken: string; refreshToken: string };
}

describe('POST /auth/register', () => {
  it('creates a user and returns only the user DTO', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(userDtoSchema.parse(res.body)).toMatchObject({ email: 'ann@example.com', name: 'Ann', role: 'user' });
    expect(await User.countDocuments()).toBe(1);
  });

  it('rejects an invalid body with 400 and details', async () => {
    const res = await register({ email: 'nope', name: '', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThanOrEqual(3);
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects role: "admin" with 400 and stores nothing', async () => {
    const res = await register({ ...body, role: 'admin' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects a duplicate email with 409 and keeps one user', async () => {
    await register();
    const res = await register({ ...body, name: 'Other', email: ' ANN@example.com ' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Email is already registered' } });
    expect(await User.countDocuments()).toBe(1);
  });

  it('lets exactly one of two parallel registrations with one email win', async () => {
    const results = await Promise.all([register(), register()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
  });
});

describe('POST /auth/login', () => {
  it('returns tokens and the user DTO', async () => {
    await register();
    const res = await login();
    expect(res.status).toBe(200);
    const parsed = loginResponseSchema.parse(res.body);
    expect(parsed.user.email).toBe('ann@example.com');
  });

  it('answers a wrong password and an unknown email with the same 401 body', async () => {
    await register();
    const wrong = await login('ann@example.com', 'wrong password');
    const unknown = await login('nobody@example.com');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects an unknown field with 400', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'a@b.co', password: 'x', admin: true });
    expect(res.status).toBe(400);
  });

  it('works for a user created directly in the database', async () => {
    const { user, password } = await createUser();
    const res = await login(user.email, password);
    expect(res.status).toBe(200);
  });
});

describe('POST /auth/refresh', () => {
  it('returns a new pair and the old refresh token then fails', async () => {
    const first = await registerAndLogin();
    const res = await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(res.status).toBe(200);
    const next = tokenPairSchema.parse(res.body);
    expect(next.refreshToken).not.toBe(first.refreshToken);

    const replay = await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('revokes the whole family when an old token is reused', async () => {
    const first = await registerAndLogin();
    const second = (await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken })).body;
    await request(app).post('/auth/refresh').send({ refreshToken: first.refreshToken });
    const newest = await request(app).post('/auth/refresh').send({ refreshToken: second.refreshToken });
    expect(newest.status).toBe(401);
  });

  it('lets exactly one of two concurrent refreshes succeed', async () => {
    const { refreshToken } = await registerAndLogin();
    const send = () => request(app).post('/auth/refresh').send({ refreshToken });
    const results = await Promise.all([send(), send()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
  });

  it('rejects an access token presented as a refresh token', async () => {
    const { accessToken } = await registerAndLogin();
    const res = await request(app).post('/auth/refresh').send({ refreshToken: accessToken });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a missing refresh token with 400', async () => {
    const res = await request(app).post('/auth/refresh').send({});
    expect(res.status).toBe(400);
  });
});

describe('POST /auth/logout', () => {
  it('returns 204 and the token can no longer refresh', async () => {
    const { refreshToken } = await registerAndLogin();
    const out = await request(app).post('/auth/logout').send({ refreshToken });
    expect(out.status).toBe(204);
    expect(out.body).toEqual({});
    const again = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(again.status).toBe(401);
  });

  it('rejects a validly signed refresh token that was never stored with 401', async () => {
    const { user } = await createUser();
    const { signRefreshToken } = await import('../../src/services/token.service');
    const res = await request(app).post('/auth/logout').send({ refreshToken: signRefreshToken(user.id) });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a missing token with 400', async () => {
    const res = await request(app).post('/auth/logout').send({});
    expect(res.status).toBe(400);
  });
});
