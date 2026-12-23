import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { User } from '../../src/models/user.model';
import { loginUser } from '../../src/services/auth.service';
import { ensureAdmin } from '../../src/services/users.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

const input = { email: 'root@example.com', name: 'Root', password: 'password123' };

const stored = async (email = input.email) =>
  (await User.findOne({ email }).select('+passwordHash +refreshTokenHashes').orFail()).toObject();

// An unrelated account, inserted before the target so that an unfiltered query would hit it first.
async function addBystander() {
  const { user } = await createUser({ refreshTokenHashes: ['other'] });
  const before = await stored(user.email);
  return async () => expect(await stored(user.email)).toEqual(before);
}

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterEach(() => jest.restoreAllMocks());
afterAll(disconnectTestDb);

describe('ensureAdmin', () => {
  it('creates an admin with a bcrypt hash and a normalised email', async () => {
    jest.replaceProperty(env, 'BCRYPT_ROUNDS', 5);
    const expectBystanderUntouched = await addBystander();
    await expect(ensureAdmin({ ...input, email: '  Root@Example.COM ' })).resolves.toBe('created');
    const user = await stored();
    expect(user).toMatchObject({ email: input.email, name: input.name, role: 'admin' });
    expect(await bcrypt.compare(input.password, user.passwordHash)).toBe(true);
    expect(bcrypt.getRounds(user.passwordHash)).toBe(5);
    await expectBystanderUntouched();
  });

  it('writes the new account once, already as admin', async () => {
    const create = jest.spyOn(User, 'create');
    const update = jest.spyOn(User, 'updateOne');
    await ensureAdmin(input);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin' }));
    expect(update).not.toHaveBeenCalled();
  });

  it('changes nothing on a second run', async () => {
    await ensureAdmin(input);
    const before = await stored();
    await expect(ensureAdmin({ ...input, name: 'Other', password: 'different123' })).resolves.toBe('unchanged');
    expect(await stored()).toEqual(before);
    expect(await User.countDocuments()).toBe(1);
  });

  it('promotes an existing user, keeping password, name and sessions', async () => {
    const expectBystanderUntouched = await addBystander();
    await createUser({ email: input.email, name: 'Ann', password: input.password, refreshTokenHashes: ['digest'] });
    const before = await stored();
    await expect(ensureAdmin({ ...input, email: ' ROOT@Example.com  ' })).resolves.toBe('promoted');
    expect(await stored()).toEqual({ ...before, role: 'admin', updatedAt: expect.any(Date) });
    expect(await User.countDocuments()).toBe(2);
    await expectBystanderUntouched();
  });

  it('refuses to promote an account that has another password', async () => {
    const expectBystanderUntouched = await addBystander();
    await createUser({ email: input.email, password: 'someone else', refreshTokenHashes: ['digest'] });
    const before = await stored();
    await expect(ensureAdmin(input)).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'An account with this email already exists and ADMIN_PASSWORD is not its password',
    });
    expect(await stored()).toEqual(before);
    expect(await User.countDocuments()).toBe(2);
    await expectBystanderUntouched();
  });

  it('creates an admin for a new email although another admin exists', async () => {
    await createUser({ role: 'admin' });
    await expect(ensureAdmin(input)).resolves.toBe('created');
    expect((await stored()).role).toBe('admin');
  });

  it('keeps spaces at both ends of the password when creating', async () => {
    const password = '  password123  ';
    await ensureAdmin({ ...input, password });
    await expect(loginUser(input.email, password)).resolves.toHaveProperty('accessToken');
  });

  it('keeps spaces at both ends of the password when promoting', async () => {
    const password = '  password123  ';
    await createUser({ email: input.email, password });
    await expect(ensureAdmin({ ...input, password })).resolves.toBe('promoted');
  });

  it('reports created once for two parallel runs', async () => {
    const results = await Promise.allSettled([ensureAdmin(input), ensureAdmin(input)]);
    expect(results.filter((r) => r.status === 'fulfilled' && r.value === 'created')).toHaveLength(1);
    expect(await User.countDocuments()).toBe(1);
  });

  it('creates an admin who can log in', async () => {
    await ensureAdmin(input);
    const { user } = await loginUser(input.email, input.password);
    expect(user.role).toBe('admin');
  });
});
