import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import { tokenPairSchema } from '../../src/schemas/auth.schema';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { accessTokenFor, createUser } from '../helpers/factories';

const app = createApp();
const input = { email: 'ann@example.com', name: 'Ann', password: 'password123' };
const register = (body: object) => request(app).post('/auth/register').send(body);
const login = (body: object) => request(app).post('/auth/login').send(body);

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('POST /auth/register', () => {
  it('returns 201 with the user DTO', async () => {
    const res = await register(input);
    expect(res.status).toBe(201);
    expect(userDtoSchema.parse(res.body)).toMatchObject({ email: input.email, name: 'Ann', role: 'user' });
  });

  it('accepts a name of 50 emoji and returns it unchanged', async () => {
    const name = '😀'.repeat(50);
    const res = await register({ ...input, name });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe(name);
  });

  it('returns 409 for a duplicate email', async () => {
    await register(input);
    const res = await register({ ...input, email: 'ANN@example.com' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code: 'CONFLICT', message: 'Email is already registered' } });
    expect(await User.countDocuments()).toBe(1);
  });

  it('returns 400 with details for an invalid body and stores nothing', async () => {
    const res = await register({ email: 'nope', name: '', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(['email', 'name', 'password']);
    expect(await User.countDocuments()).toBe(0);
  });

  it('returns 400 for a role field and stores nothing', async () => {
    const res = await register({ ...input, role: 'admin' });
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it('answers two parallel registrations with one 201 and one 409', async () => {
    const results = await Promise.all([register(input), register(input)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
  });
});

describe('POST /auth/login', () => {
  it('returns 200 with the tokens and the user', async () => {
    const { user, password } = await createUser();
    const res = await login({ email: user.email, password });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      user: expect.anything(),
    });
    expect(userDtoSchema.parse(res.body.user).id).toBe(user._id.toString());
  });

  it('answers a wrong password and an unknown email with the same 401', async () => {
    const { user } = await createUser();
    const wrong = await login({ email: user.email, password: 'wrong password' });
    const unknown = await login({ email: 'nobody@example.com', password: 'wrong password' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('returns 400 for an invalid body', async () => {
    const res = await login({ email: 'ann@example.com' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

const refresh = (refreshToken: string) => request(app).post('/auth/refresh').send({ refreshToken });
const logout = (refreshToken: string) => request(app).post('/auth/logout').send({ refreshToken });

async function signIn(): Promise<string> {
  const { user, password } = await createUser();
  const res = await login({ email: user.email, password });
  return res.body.refreshToken;
}

describe('POST /auth/refresh', () => {
  it('returns a new pair and rejects the old token afterwards', async () => {
    const old = await signIn();
    const res = await refresh(old);
    expect(res.status).toBe(200);
    expect(tokenPairSchema.parse(res.body).refreshToken).not.toBe(old);
    expect((await refresh(old)).status).toBe(401);
  });

  it('revokes the newer token after reuse, but not another user', async () => {
    const old = await signIn();
    const other = await signIn();
    const newer = (await refresh(old)).body.refreshToken;
    expect((await refresh(old)).status).toBe(401);
    expect((await refresh(newer)).status).toBe(401);
    expect((await refresh(other)).status).toBe(200);
  });

  it('answers two concurrent refreshes with one 200 and one 401', async () => {
    const token = await signIn();
    const results = await Promise.all([refresh(token), refresh(token)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    const winner = results.find((r) => r.status === 200);
    expect((await refresh(winner?.body.refreshToken)).status).toBe(401);
  });

  it('returns 400 for a missing body', async () => {
    const res = await request(app).post('/auth/refresh');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 for an access token', async () => {
    const { user } = await createUser();
    const res = await refresh(accessTokenFor(user));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: 'Invalid token' } });
  });
});

describe('POST /auth/logout', () => {
  it('returns an empty 204, after which the token cannot refresh', async () => {
    const token = await signIn();
    const res = await logout(token);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect((await refresh(token)).status).toBe(401);
  });

  it('returns 401 for an already-used token', async () => {
    const token = await signIn();
    await logout(token);
    expect((await logout(token)).status).toBe(401);
  });

  it('returns 401 for an unknown token', async () => {
    expect((await logout('unknown')).status).toBe(401);
  });

  it('returns 400 for a missing body', async () => {
    const res = await request(app).post('/auth/logout');
    expect(res.status).toBe(400);
  });
});
