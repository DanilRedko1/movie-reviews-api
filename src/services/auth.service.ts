import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { User, type UserDocument } from '../models/user.model';
import type { LoginBody, RegisterBody } from '../schemas/auth.schema';
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from './token.service';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const MAX_SESSIONS = 5;

// Compared against when the email is unknown, so both failures cost one bcrypt round.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('not-a-real-password', env.BCRYPT_ROUNDS));

const badCredentials = () => new AppError(401, 'UNAUTHENTICATED', 'Invalid email or password');

function issuePair(userId: string): TokenPair {
  return { accessToken: signAccessToken(userId), refreshToken: signRefreshToken(userId) };
}

export async function registerUser(input: RegisterBody): Promise<UserDocument> {
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  try {
    return await User.create({ email: input.email, name: input.name, passwordHash });
  } catch (err) {
    if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'Email is already registered');
    }
    throw err;
  }
}

export async function loginUser(
  email: LoginBody['email'],
  password: LoginBody['password'],
): Promise<TokenPair & { user: UserDocument }> {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !matches) throw badCredentials();

  const tokens = issuePair(user.id);
  await User.updateOne(
    { _id: user._id },
    { $push: { refreshTokenHashes: { $each: [hashToken(tokens.refreshToken)], $slice: -MAX_SESSIONS } } },
  );
  return { ...tokens, user };
}

async function revokeAll(userId: string): Promise<never> {
  await User.updateOne({ _id: userId }, { $set: { refreshTokenHashes: [] } });
  throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token is no longer valid');
}

export async function refreshSession(refreshToken: string): Promise<TokenPair> {
  const { sub } = verifyRefreshToken(refreshToken);
  const tokens = issuePair(sub);
  // Match user and old digest and swap in the new one in a single atomic write.
  const rotated = await User.findOneAndUpdate(
    { _id: sub, refreshTokenHashes: hashToken(refreshToken) },
    { $set: { 'refreshTokenHashes.$': hashToken(tokens.refreshToken) } },
    { projection: { _id: 1 } },
  );
  if (!rotated) return revokeAll(sub);
  return tokens;
}

export async function logoutUser(refreshToken: string): Promise<void> {
  const { sub } = verifyRefreshToken(refreshToken);
  const removed = await User.findOneAndUpdate(
    { _id: sub, refreshTokenHashes: hashToken(refreshToken) },
    { $pull: { refreshTokenHashes: hashToken(refreshToken) } },
    { projection: { _id: 1 } },
  );
  if (!removed) await revokeAll(sub);
}
