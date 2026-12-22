import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { signAccessToken, signRefreshToken } from '../../src/services/token.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createUser } from '../helpers/factories';

const app = createApp();
const getMe = (header?: string) => {
  const req = request(app).get('/users/me');
  return header === undefined ? req : req.set('Authorization', header);
};

async function expectUnauthorized(header: string | undefined, message: string, code = 'UNAUTHENTICATED') {
  const res = await getMe(header);
  expect(res.status).toBe(401);
  expect(res.headers['www-authenticate']).toBe('Bearer');
  expect(res.body).toEqual({ error: { code, message } });
}

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterEach(() => jest.restoreAllMocks());
afterAll(disconnectTestDb);

describe('GET /users/me', () => {
  it('returns 200 with the user DTO', async () => {
    const { user } = await createUser();
    const res = await getMe(authHeaderFor(user));
    expect(res.status).toBe(200);
    expect(userDtoSchema.parse(res.body)).toMatchObject({ id: user._id.toString(), email: user.email });
  });

  it.each([undefined, 'Token abc', 'Bearer', 'Bearer a b'])('returns 401 for the header %j', async (header) => {
    await expectUnauthorized(header, 'Missing or malformed Authorization header');
  });

  it('returns 401 for a garbage token', async () => {
    await expectUnauthorized('Bearer garbage', 'Invalid token');
  });

  it('returns 401 for a refresh token used as an access token', async () => {
    const { user } = await createUser();
    await expectUnauthorized(`Bearer ${signRefreshToken(user._id.toString())}`, 'Invalid token');
  });

  it('returns 401 TOKEN_EXPIRED for an expired access token', async () => {
    const { user } = await createUser();
    const token = signAccessToken(user._id.toString(), '-1s');
    await expectUnauthorized(`Bearer ${token}`, 'Access token has expired', 'TOKEN_EXPIRED');
  });

  it('returns 401 for the token of a deleted user', async () => {
    const { user } = await createUser();
    await user.deleteOne();
    await expectUnauthorized(authHeaderFor(user), 'Invalid token');
  });

  it('reads the role from the database, not from the token', async () => {
    const { user } = await createUser();
    const header = authHeaderFor(user);
    await User.updateOne({ _id: user._id }, { role: 'admin' });
    const res = await getMe(header);
    expect(res.body.role).toBe('admin');
  });

  it('keeps a database failure a 500 without WWW-Authenticate', async () => {
    const { user } = await createUser();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(User, 'findById').mockReturnValueOnce({ lean: () => Promise.reject(new Error('db down')) } as never);
    const res = await getMe(authHeaderFor(user));
    expect(res.status).toBe(500);
    expect(res.headers['www-authenticate']).toBeUndefined();
  });
});
