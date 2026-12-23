import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { User } from '../../src/models/user.model';
import { loginUser } from '../../src/services/auth.service';
import { ensureAdmin } from '../../src/services/users.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

const input = { email: 'root@example.com', name: 'Root', password: 'password123' };

const stored = async () =>
  (await User.findOne().select('+passwordHash +refreshTokenHashes').orFail()).toObject();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterEach(() => jest.restoreAllMocks());
afterAll(disconnectTestDb);

describe('ensureAdmin', () => {
  it('creates an admin with a bcrypt hash and a normalised email', async () => {
    jest.replaceProperty(env, 'BCRYPT_ROUNDS', 5);
    await expect(ensureAdmin({ ...input, email: '  Root@Example.COM ' })).resolves.toBe('created');
    const user = await stored();
    expect(user).toMatchObject({ email: input.email, name: input.name, role: 'admin' });
    expect(await bcrypt.compare(input.password, user.passwordHash)).toBe(true);
    expect(bcrypt.getRounds(user.passwordHash)).toBe(5);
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
    await createUser({ email: input.email, name: 'Ann', password: input.password, refreshTokenHashes: ['digest'] });
    const before = await stored();
    await expect(ensureAdmin({ ...input, email: ' ROOT@Example.com  ' })).resolves.toBe('promoted');
    expect(await stored()).toEqual({ ...before, role: 'admin', updatedAt: expect.any(Date) });
    expect(await User.countDocuments()).toBe(1);
  });

  it('refuses to promote an account that has another password', async () => {
    await createUser({ email: input.email, password: 'someone else', refreshTokenHashes: ['digest'] });
    const before = await stored();
    await expect(ensureAdmin(input)).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'An account with this email already exists and ADMIN_PASSWORD is not its password',
    });
    expect(await stored()).toEqual(before);
    expect(await User.countDocuments()).toBe(1);
  });

  it('creates an admin who can log in', async () => {
    await ensureAdmin(input);
    const { user } = await loginUser(input.email, input.password);
    expect(user.role).toBe('admin');
  });
});
