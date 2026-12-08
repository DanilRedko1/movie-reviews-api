import request from 'supertest';
import { createApp } from '../../src/app';
import { Review } from '../../src/models/review.model';
import { User } from '../../src/models/user.model';
import { userDtoSchema } from '../../src/schemas/user.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createReview, createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const app = createApp();
const UNKNOWN_ID = 'a'.repeat(24);

const patchRole = (id: string, body: unknown, header?: string) => {
  const req = request(app).patch(`/users/${id}/role`);
  return (header ? req.set('Authorization', header) : req).send(body as object);
};
const roleOf = async (id: string) => (await User.findById(id))?.role;

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body.error.code).toBe(code);
}

describe('PATCH /users/:id/role', () => {
  it('lets an admin promote a user and returns the strict User DTO', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: target } = await createUser();
    const res = await patchRole(target.id, { role: 'admin' }, authHeaderFor(admin));
    expect(res.status).toBe(200);
    expect(userDtoSchema.parse(res.body)).toMatchObject({ id: target.id, role: 'admin' });
    expect(await roleOf(target.id)).toBe('admin');
  });

  it('lets an admin demote another admin', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: other } = await createUser({ role: 'admin' });
    const res = await patchRole(other.id, { role: 'user' }, authHeaderFor(admin));
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
    expect(await roleOf(other.id)).toBe('user');
  });

  it('treats setting the current role as a 200 no-op', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: target } = await createUser();
    const res = await patchRole(target.id, { role: 'user' }, authHeaderFor(admin));
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('user');
  });

  it('answers 401 to an anonymous caller', async () => {
    const { user: target } = await createUser();
    expectError(await patchRole(target.id, { role: 'admin' }), 401, 'UNAUTHENTICATED');
    expect(await roleOf(target.id)).toBe('user');
  });

  it('answers 403 to a normal user and leaves the target unchanged', async () => {
    const { user: caller } = await createUser();
    const { user: target } = await createUser();
    expectError(await patchRole(target.id, { role: 'admin' }, authHeaderFor(caller)), 403, 'FORBIDDEN');
    expect(await roleOf(target.id)).toBe('user');
    expect(await roleOf(caller.id)).toBe('user');
  });

  it('forbids an admin from changing their own role by sending their id in upper case', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await patchRole(admin.id.toUpperCase(), { role: 'user' }, authHeaderFor(admin));
    expectError(res, 403, 'FORBIDDEN');
    expect(await roleOf(admin.id)).toBe('admin');
  });

  it('forbids an admin from changing their own role', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await patchRole(admin.id, { role: 'user' }, authHeaderFor(admin));
    expectError(res, 403, 'FORBIDDEN');
    expect(res.body.error.message).toBe('You cannot change your own role');
    expect(await roleOf(admin.id)).toBe('admin');
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await patchRole(UNKNOWN_ID, { role: 'admin' }, authHeaderFor(admin));
    expectError(res, 404, 'NOT_FOUND');
    expect(res.body.error.message).toBe('User not found');
    expectError(await patchRole('nope', { role: 'admin' }, authHeaderFor(admin)), 400, 'VALIDATION_ERROR');
  });

  it('answers 400 for an invalid role or an unknown field and writes nothing', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: target } = await createUser();
    for (const body of [{ role: 'root' }, {}, { role: 'admin', name: 'x' }]) {
      expectError(await patchRole(target.id, body, authHeaderFor(admin)), 400, 'VALIDATION_ERROR');
    }
    expect(await roleOf(target.id)).toBe('user');
  });

  it('takes effect at once for a token issued before the promotion', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: promoted } = await createUser();
    const oldHeader = authHeaderFor(promoted);
    const review = await createReview();
    const before = await request(app).delete(`/reviews/${review.id}`).set('Authorization', oldHeader);
    expectError(before, 403, 'FORBIDDEN');

    expect((await patchRole(promoted.id, { role: 'admin' }, authHeaderFor(admin))).status).toBe(200);

    const after = await request(app).delete(`/reviews/${review.id}`).set('Authorization', oldHeader);
    expect(after.status).toBe(204);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('takes effect at once for a token issued before the demotion', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: demoted } = await createUser({ role: 'admin' });
    const { user: target } = await createUser();
    const oldHeader = authHeaderFor(demoted);
    expect((await patchRole(target.id, { role: 'user' }, oldHeader)).status).toBe(200);

    expect((await patchRole(demoted.id, { role: 'user' }, authHeaderFor(admin))).status).toBe(200);

    expectError(await patchRole(target.id, { role: 'admin' }, oldHeader), 403, 'FORBIDDEN');
    expect(await roleOf(target.id)).toBe('user');
  });
});
