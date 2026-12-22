import request from 'supertest';
import { createApp } from '../../src/app';
import { env } from '../../src/config/env';
import { User } from '../../src/models/user.model';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';

const input = { email: 'ann@example.com', name: 'Ann', password: 'password123' };
const credentials = { email: input.email, password: input.password };
const tooMany = { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again later' } };

// A fresh app per test, so each one starts with its own counter.
const limitedApp = () => createApp({ authRateLimitMax: 2 });
let warn: jest.SpyInstance;
let error: jest.SpyInstance;

beforeAll(connectTestDb);
beforeEach(async () => {
  await clearTestDb();
  warn = jest.spyOn(console, 'warn');
  error = jest.spyOn(console, 'error');
});
afterEach(() => {
  // express-rate-limit reports misconfiguration on the console.
  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});
afterAll(disconnectTestDb);

describe('auth rate limit', () => {
  it('answers the third login with 429 and the rate limit headers', async () => {
    const app = limitedApp();
    const login = () => request(app).post('/auth/login').send(credentials);
    expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(401);
    const res = await login();
    expect(res.status).toBe(429);
    expect(res.body).toEqual(tooMany);
    expect(res.headers.ratelimit).toMatch(/r=0; t=\d+/);
    expect(res.headers['retry-after']).toMatch(/^\d+$/);
  });

  it('shares one counter between register, login and refresh, successes included', async () => {
    const app = limitedApp();
    expect((await request(app).post('/auth/register').send(input)).status).toBe(201);
    const session = await request(app).post('/auth/login').send(credentials);
    expect(session.status).toBe(200);
    const { refreshToken } = session.body;
    const res = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(res.status).toBe(429);
    expect(res.body).toEqual(tooMany);
    // The blocked request never reached the rotation.
    const user = await User.findOne().select('+refreshTokenHashes').orFail();
    expect(user.refreshTokenHashes).toHaveLength(1);
  });

  it('counts invalid bodies, and stores nothing once limited', async () => {
    const app = limitedApp();
    const register = (body: object) => request(app).post('/auth/register').send(body);
    expect((await register({})).status).toBe(400);
    expect((await register({})).status).toBe(400);
    expect((await register(input)).status).toBe(429);
    expect(await User.countDocuments()).toBe(0);
  });

  it('takes the limit from the environment, over a 15 minute window', async () => {
    const res = await request(createApp()).post('/auth/login').send({});
    expect(res.headers['ratelimit-policy']).toContain(`q=${env.AUTH_RATE_LIMIT_MAX}; w=900;`);
  });

  it('does not limit logout', async () => {
    const app = limitedApp();
    for (let i = 0; i < 3; i++) await request(app).post('/auth/login').send({});
    for (let i = 0; i < 3; i++) {
      expect((await request(app).post('/auth/logout').send({})).status).toBe(400);
    }
  });

  it('keeps a separate counter for each app', async () => {
    const first = limitedApp();
    for (let i = 0; i < 3; i++) await request(first).post('/auth/login').send({});
    expect((await request(limitedApp()).post('/auth/login').send({})).status).toBe(400);
  });
});
