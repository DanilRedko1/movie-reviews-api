import { User } from '../../src/models/user.model';
import { loginUser } from '../../src/services/auth.service';
import { ensureAdmin } from '../../src/services/users.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const input = { email: 'root@example.com', password: 'a long admin password', name: 'Root' };

const hashOf = async (email: string) => (await User.findOne({ email }).select('+passwordHash'))?.passwordHash;

describe('ensureAdmin (real database)', () => {
  it('creates an admin who can then log in with the given password', async () => {
    expect(await ensureAdmin(input)).toBe('created');
    const user = await User.findOne({ email: input.email });
    expect(user).toMatchObject({ role: 'admin', name: 'Root' });
    const login = await loginUser(input.email, input.password);
    expect(login.user.id).toBe(user!.id);
  });

  it('never stores the raw password', async () => {
    await ensureAdmin(input);
    const hash = await hashOf(input.email);
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(hash).not.toContain(input.password);
  });

  it('promotes an existing normal user without touching the password hash', async () => {
    const { user } = await createUser({ email: input.email, name: 'Original' });
    const before = await hashOf(input.email);
    expect(await ensureAdmin(input)).toBe('promoted');
    const after = await User.findById(user.id).select('+passwordHash');
    expect(after).toMatchObject({ role: 'admin', name: 'Original' });
    expect(after!.passwordHash).toBe(before);
    expect(await User.countDocuments()).toBe(1);
  });

  it('returns unchanged and writes nothing on a second run', async () => {
    await ensureAdmin(input);
    const before = (await User.findOne({ email: input.email }).select('+passwordHash'))!.toObject();
    expect(await ensureAdmin({ ...input, password: 'a different password' })).toBe('unchanged');
    const after = (await User.findOne({ email: input.email }).select('+passwordHash'))!.toObject();
    expect(after).toEqual(before);
    expect(await User.countDocuments()).toBe(1);
  });

  it('treats a differently cased, space-padded email as the same account', async () => {
    await createUser({ email: input.email });
    expect(await ensureAdmin({ ...input, email: '  ROOT@Example.COM ' })).toBe('promoted');
    expect(await User.countDocuments()).toBe(1);
    expect((await User.findOne({ email: input.email }))?.role).toBe('admin');
  });
});
