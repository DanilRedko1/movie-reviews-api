import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { User, type UserDocument } from '../models/user.model';
import type { RegisterBody } from '../schemas/auth.schema';
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from './token.service';

const MAX_SESSIONS = 5;

// Compared against for unknown emails, so both failures take the same time.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('not-a-real-password', env.BCRYPT_ROUNDS));

const badCredentials = () => new AppError(401, 'UNAUTHENTICATED', 'Invalid email or password');

const isDuplicateEmail = (err: unknown) => {
  const e = err as { code?: unknown; keyPattern?: object };
  return e.code === 11000 && 'email' in (e.keyPattern ?? {});
};

export async function registerUser({ email, name, password }: RegisterBody): Promise<UserDocument> {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  try {
    return await User.create({ email, name, passwordHash });
  } catch (err) {
    if (isDuplicateEmail(err)) throw new AppError(409, 'CONFLICT', 'Email is already registered');
    throw err;
  }
}

export async function loginUser(email: string, password: string) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !matches) throw badCredentials();

  const userId = user._id.toString();
  const accessToken = signAccessToken(userId);
  const refreshToken = signRefreshToken(userId);
  const { matchedCount } = await User.updateOne(
    { _id: user._id },
    { $push: { refreshTokenHashes: { $each: [hashToken(refreshToken)], $slice: -MAX_SESSIONS } } },
  );
  if (!matchedCount) throw badCredentials(); // deleted meanwhile: the session was never stored
  return { accessToken, refreshToken, user };
}

// A valid refresh JWT whose digest is gone was already used: end every session of that user.
async function revokeAll(userId: string): Promise<never> {
  await User.updateOne({ _id: userId }, { $set: { refreshTokenHashes: [] } });
  throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token is no longer valid');
}

export async function refreshSession(token: string) {
  const { sub } = verifyRefreshToken(token);
  const accessToken = signAccessToken(sub);
  const refreshToken = signRefreshToken(sub);
  // One atomic match-and-replace, so a token can never produce two successors.
  const user = await User.findOneAndUpdate(
    { _id: sub, refreshTokenHashes: hashToken(token) },
    { $set: { 'refreshTokenHashes.$': hashToken(refreshToken) } },
    { projection: { _id: 1 } },
  );
  if (!user) await revokeAll(sub);
  return { accessToken, refreshToken };
}

export async function logoutUser(token: string): Promise<void> {
  const { sub } = verifyRefreshToken(token);
  const digest = hashToken(token);
  const { matchedCount } = await User.updateOne(
    { _id: sub, refreshTokenHashes: digest },
    { $pull: { refreshTokenHashes: digest } },
  );
  if (!matchedCount) await revokeAll(sub);
}
