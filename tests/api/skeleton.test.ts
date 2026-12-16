import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

describe('app skeleton', () => {
  it('returns 404 NOT_FOUND in the error shape for an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' } });
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(app).post('/anything').set('Content-Type', 'application/json').send('{"a":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over 10 kB', async () => {
    const res = await request(app)
      .post('/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ a: 'x'.repeat(11 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
