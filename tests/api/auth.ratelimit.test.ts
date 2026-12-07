import request from 'supertest';
import { createApp } from '../../src/app';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('auth rate limit', () => {
  it('answers the third login with 429 RATE_LIMITED in the error shape', async () => {
    const app = createApp({ authRateLimitMax: 2 });
    const attempt = () => request(app).post('/auth/login').send({ email: 'a@b.co', password: 'whatever1' });
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const res = await attempt();
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
  });

  it('counts register and refresh in the same budget but not logout', async () => {
    const app = createApp({ authRateLimitMax: 2 });
    await request(app).post('/auth/register').send({});
    await request(app).post('/auth/refresh').send({});
    expect((await request(app).post('/auth/register').send({})).status).toBe(429);
    expect((await request(app).post('/auth/logout').send({})).status).toBe(400);
  });
});
