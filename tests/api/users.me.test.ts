import request from 'supertest';
import { createApp } from '../../src/app';
import { User } from '../../src/models/user.model';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { signAccessToken, signRefreshToken } from '../../src/services/token.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { accessTokenFor, authHeaderFor, createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const app = createApp();

function expectUnauthenticated(res: request.Response, code = 'UNAUTHENTICATED') {
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe(code);
  expect(res.headers['www-authenticate']).toBe('Bearer');
}

describe('GET /users/me', () => {
  it('returns the signed-in user as a strict DTO', async () => {
    const { user } = await createUser({ role: 'admin' });
    const res = await request(app).get('/users/me').set('Authorization', authHeaderFor(user));
    expect(res.status).toBe(200);
    expect(userDtoSchema.parse(res.body)).toMatchObject({ id: user.id, email: user.email, role: 'admin' });
  });

  it('rejects a request without a header', async () => {
    expectUnauthenticated(await request(app).get('/users/me'));
  });

  it('rejects a malformed header', async () => {
    const { user } = await createUser();
    for (const value of ['Bearer', 'Bearer ', accessTokenFor(user), `Bearer ${accessTokenFor(user)} extra`]) {
      expectUnauthenticated(await request(app).get('/users/me').set('Authorization', value));
    }
  });

  it('rejects the scheme JWT', async () => {
    const { user } = await createUser();
    const res = await request(app).get('/users/me').set('Authorization', `JWT ${accessTokenFor(user)}`);
    expectUnauthenticated(res);
  });

  it('rejects a refresh token in place of an access token', async () => {
    const { user } = await createUser();
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${signRefreshToken(user.id)}`);
    expectUnauthenticated(res);
  });

  it('rejects a token of a user deleted from the database', async () => {
    const { user } = await createUser();
    const header = authHeaderFor(user);
    await User.deleteOne({ _id: user._id });
    expectUnauthenticated(await request(app).get('/users/me').set('Authorization', header));
  });

  it('answers an expired access token with TOKEN_EXPIRED', async () => {
    const { user } = await createUser();
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${signAccessToken(user.id, -10)}`);
    expectUnauthenticated(res, 'TOKEN_EXPIRED');
  });

  it('reads the role from the database, not from the token', async () => {
    const { user } = await createUser();
    const header = authHeaderFor(user);
    await User.updateOne({ _id: user._id }, { role: 'admin' });
    const res = await request(app).get('/users/me').set('Authorization', header);
    expect(res.body.role).toBe('admin');
  });
});
