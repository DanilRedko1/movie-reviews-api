import request from 'supertest';
import { createApp } from '../../src/app';

const app = createApp();

function expectErrorShape(body: unknown, code: string) {
  expect(body).toEqual({ error: { code, message: expect.any(String) } });
}

describe('app skeleton', () => {
  it('returns 404 NOT_FOUND for an unknown route', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expectErrorShape(res.body, 'NOT_FOUND');
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(app)
      .post('/anything')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expectErrorShape(res.body, 'VALIDATION_ERROR');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over 10 kB', async () => {
    const res = await request(app)
      .post('/anything')
      .send({ big: 'x'.repeat(11 * 1024) });
    expect(res.status).toBe(413);
    expectErrorShape(res.body, 'PAYLOAD_TOO_LARGE');
  });
});
