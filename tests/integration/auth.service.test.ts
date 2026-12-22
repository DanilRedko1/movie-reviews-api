import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { User } from '../../src/models/user.model';
import { loginUser, logoutUser, refreshSession, registerUser } from '../../src/services/auth.service';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/services/token.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createUser } from '../helpers/factories';

const input = { email: 'ann@example.com', name: 'Ann', password: 'password123' };
const badCredentials = { status: 401, code: 'UNAUTHENTICATED', message: 'Invalid email or password' };
const emailTaken = { status: 409, code: 'CONFLICT', message: 'Email is already registered' };

const stored = (email: string) =>
  User.findOne({ email }).select('+passwordHash +refreshTokenHashes').orFail();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterEach(() => jest.restoreAllMocks());
afterAll(disconnectTestDb);

describe('registerUser', () => {
  it('stores a bcrypt hash, never the password', async () => {
    await registerUser(input);
    const user = await stored(input.email);
    expect(user.passwordHash).not.toBe(input.password);
    expect(await bcrypt.compare(input.password, user.passwordHash)).toBe(true);
    expect(user.role).toBe('user');
  });

  it('hashes with the configured bcrypt cost', async () => {
    jest.replaceProperty(env, 'BCRYPT_ROUNDS', 5);
    await registerUser(input);
    expect(bcrypt.getRounds((await stored(input.email)).passwordHash)).toBe(5);
  });

  it('leaves the hashes out of a plain query', async () => {
    const { user, password } = await createUser();
    await loginUser(user.email, password);
    const found = (await User.findOne().orFail()).toObject();
    expect(found).not.toHaveProperty('passwordHash');
    expect(found).not.toHaveProperty('refreshTokenHashes');
  });

  it('rejects a duplicate email', async () => {
    await registerUser(input);
    await expect(registerUser(input)).rejects.toMatchObject(emailTaken);
    expect(await User.countDocuments()).toBe(1);
  });

  it('lets exactly one of two parallel registrations succeed', async () => {
    const results = await Promise.allSettled([registerUser(input), registerUser(input)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: emailTaken });
    expect(await User.countDocuments()).toBe(1);
  });

  it('passes a duplicate key on another field through', async () => {
    const error = Object.assign(new Error('dup'), { code: 11000, keyPattern: { name: 1 } });
    jest.spyOn(User, 'create').mockRejectedValueOnce(error);
    await expect(registerUser(input)).rejects.toBe(error);
  });
});

describe('loginUser', () => {
  it('returns a token pair and stores only the refresh digest', async () => {
    const { user, password } = await createUser();
    const session = await loginUser(user.email, password);
    const sub = user._id.toString();
    expect(verifyAccessToken(session.accessToken)).toEqual({ sub });
    expect(verifyRefreshToken(session.refreshToken)).toEqual({ sub });
    expect(session.user._id.toString()).toBe(sub);
    const hashes = (await stored(user.email)).refreshTokenHashes;
    expect([...hashes]).toEqual([hashToken(session.refreshToken)]);
  });

  it('keeps at most 5 digests, dropping the oldest', async () => {
    const { user, password } = await createUser();
    const digests: string[] = [];
    for (let i = 0; i < 6; i++) {
      digests.push(hashToken((await loginUser(user.email, password)).refreshToken));
    }
    expect([...(await stored(user.email)).refreshTokenHashes]).toEqual(digests.slice(1));
  });

  it('rejects a wrong password and stores nothing', async () => {
    const { user } = await createUser();
    await expect(loginUser(user.email, 'wrong password')).rejects.toMatchObject(badCredentials);
    expect((await stored(user.email)).refreshTokenHashes).toHaveLength(0);
  });

  it('rejects an unknown email after one bcrypt comparison', async () => {
    const compare = jest.spyOn(bcrypt, 'compare');
    const hash = jest.spyOn(bcrypt, 'hash');
    await expect(loginUser('nobody@example.com', 'password123')).rejects.toMatchObject(badCredentials);
    expect(compare).toHaveBeenCalledTimes(1);
    expect(bcrypt.getRounds(compare.mock.calls[0][1])).toBe(env.BCRYPT_ROUNDS);
    // Already built at startup, so this login costs the same as any other.
    expect(hash).not.toHaveBeenCalled();
  });

  it('issues no session when the user is deleted during login', async () => {
    const { user, password } = await createUser();
    jest.spyOn(bcrypt, 'compare').mockImplementationOnce(async () => {
      await User.deleteMany({});
      return true;
    });
    await expect(loginUser(user.email, password)).rejects.toMatchObject(badCredentials);
  });
});

const revoked = { status: 401, code: 'UNAUTHENTICATED', message: 'Refresh token is no longer valid' };

async function signedIn(times = 1) {
  const { user, password } = await createUser();
  const tokens: string[] = [];
  for (let i = 0; i < times; i++) tokens.push((await loginUser(user.email, password)).refreshToken);
  const digests = async () => [...(await stored(user.email)).refreshTokenHashes];
  return { id: user._id.toString(), tokens, digests };
}

describe('refreshSession', () => {
  it('replaces the old digest in place', async () => {
    const { tokens, digests } = await signedIn(3);
    const pair = await refreshSession(tokens[1]);
    expect(verifyAccessToken(pair.accessToken)).toEqual(verifyRefreshToken(pair.refreshToken));
    expect(await digests()).toEqual([tokens[0], pair.refreshToken, tokens[2]].map(hashToken));
  });

  it('clears all digests of that user only when a token is reused', async () => {
    const victim = await signedIn(2);
    const other = await signedIn();
    await refreshSession(victim.tokens[0]);
    await expect(refreshSession(victim.tokens[0])).rejects.toMatchObject(revoked);
    expect(await victim.digests()).toEqual([]);
    await expect(refreshSession(other.tokens[0])).resolves.toHaveProperty('refreshToken');
  });

  it('lets exactly one of two concurrent refreshes succeed, then revokes', async () => {
    const { tokens, digests } = await signedIn(2);
    const results = await Promise.allSettled([refreshSession(tokens[0]), refreshSession(tokens[0])]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: revoked });
    // The loser can only miss after the winner's write, so its revocation is always the last one.
    expect(await digests()).toEqual([]);
  });
});

describe('logoutUser', () => {
  it('removes only the presented digest', async () => {
    const { tokens, digests } = await signedIn(2);
    await logoutUser(tokens[0]);
    expect(await digests()).toEqual([hashToken(tokens[1])]);
  });

  it('treats a repeated logout as reuse', async () => {
    const { tokens, digests } = await signedIn(2);
    await logoutUser(tokens[0]);
    await expect(logoutUser(tokens[0])).rejects.toMatchObject(revoked);
    expect(await digests()).toEqual([]);
  });
});

describe.each([
  ['refreshSession', refreshSession],
  ['logoutUser', logoutUser],
])('%s with a rejected token', (_name, run) => {
  it.each([
    ['a bad signature', () => 'not.a.token'],
    ['an expired token', (id: string) => signRefreshToken(id, '-1s')],
    ['an access token', (id: string) => signAccessToken(id)],
  ])('gives 401 for %s and keeps the sessions', async (_label, make) => {
    const { id, tokens, digests } = await signedIn();
    await expect(run(make(id))).rejects.toMatchObject({ status: 401, message: 'Invalid token' });
    expect(await digests()).toEqual(tokens.map(hashToken));
  });
});
