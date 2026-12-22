import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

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
