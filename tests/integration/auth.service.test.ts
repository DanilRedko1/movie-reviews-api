import { User } from '../../src/models/user.model';
import { loginUser, logoutUser, refreshSession, registerUser } from '../../src/services/auth.service';
import { hashToken } from '../../src/services/token.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const credentials = { email: 'ann@example.com', name: 'Ann', password: 'correct horse' };

async function digestsOf(userId: string): Promise<string[]> {
  const user = await User.findById(userId).select('+refreshTokenHashes');
  return user?.refreshTokenHashes ?? [];
}

describe('auth service (real database)', () => {
  it('hides passwordHash and refreshTokenHashes from a default query', async () => {
    const created = await registerUser(credentials);
    await loginUser(credentials.email, credentials.password);
    const found = (await User.findById(created.id))!.toObject();
    expect(found).not.toHaveProperty('passwordHash');
    expect(found).not.toHaveProperty('refreshTokenHashes');
    expect(found.role).toBe('user');
  });

  it('stores a bcrypt hash, never the password', async () => {
    const created = await registerUser(credentials);
    const withHash = await User.findById(created.id).select('+passwordHash');
    expect(withHash?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(withHash?.passwordHash).not.toContain(credentials.password);
  });

  it('stores refresh digests, never the raw token', async () => {
    const user = await registerUser(credentials);
    const { refreshToken } = await loginUser(credentials.email, credentials.password);
    const stored = await digestsOf(user.id);
    expect(stored).toEqual([hashToken(refreshToken)]);
    expect(stored).not.toContain(refreshToken);
  });

  it('keeps only the newest five digests after six logins', async () => {
    const user = await registerUser(credentials);
    const tokens: string[] = [];
    for (let i = 0; i < 6; i++) tokens.push((await loginUser(credentials.email, credentials.password)).refreshToken);
    const stored = await digestsOf(user.id);
    expect(stored).toEqual(tokens.slice(1).map(hashToken));
  });

  it('rotates a refresh token in place', async () => {
    const user = await registerUser(credentials);
    const first = await loginUser(credentials.email, credentials.password);
    const second = await loginUser(credentials.email, credentials.password);
    const rotated = await refreshSession(first.refreshToken);
    expect(await digestsOf(user.id)).toEqual([hashToken(rotated.refreshToken), hashToken(second.refreshToken)]);
  });

  it('lets exactly one of two concurrent refreshes win and then holds no digests', async () => {
    const user = await registerUser(credentials);
    const { refreshToken } = await loginUser(credentials.email, credentials.password);
    const results = await Promise.allSettled([refreshSession(refreshToken), refreshSession(refreshToken)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(await digestsOf(user.id)).toEqual([]);
  });

  it('clears every digest when a rotated-out token is replayed', async () => {
    const user = await registerUser(credentials);
    await loginUser(credentials.email, credentials.password);
    const { refreshToken } = await loginUser(credentials.email, credentials.password);
    await refreshSession(refreshToken);
    await expect(refreshSession(refreshToken)).rejects.toMatchObject({ status: 401 });
    expect(await digestsOf(user.id)).toEqual([]);
  });

  it('logout removes only the presented digest', async () => {
    const user = await registerUser(credentials);
    const a = await loginUser(credentials.email, credentials.password);
    const b = await loginUser(credentials.email, credentials.password);
    await logoutUser(a.refreshToken);
    expect(await digestsOf(user.id)).toEqual([hashToken(b.refreshToken)]);
  });

  it('treats logout with an unstored token as reuse and clears all digests', async () => {
    const user = await registerUser(credentials);
    const a = await loginUser(credentials.email, credentials.password);
    await logoutUser(a.refreshToken);
    const b = await loginUser(credentials.email, credentials.password);
    await expect(logoutUser(a.refreshToken)).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(await digestsOf(user.id)).toEqual([]);
    expect(b.refreshToken).toBeTruthy();
  });

  it('rejects a duplicate email with 409 and keeps one user', async () => {
    await registerUser(credentials);
    await expect(registerUser({ ...credentials, name: 'Other' })).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Email is already registered',
    });
    expect(await User.countDocuments()).toBe(1);
  });

  it('gives the same 401 for an unknown email and a wrong password', async () => {
    await registerUser(credentials);
    const unknown = await loginUser('nobody@example.com', 'whatever123').catch((e) => e);
    const wrong = await loginUser(credentials.email, 'wrong password').catch((e) => e);
    expect(unknown).toMatchObject({ status: 401, code: 'UNAUTHENTICATED', message: 'Invalid email or password' });
    expect({ ...wrong }).toEqual({ ...unknown });
    expect(wrong.message).toBe(unknown.message);
  });
});
