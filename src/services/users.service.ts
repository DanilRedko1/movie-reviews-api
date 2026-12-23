import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { User, type UserDocument } from '../models/user.model';
import type { RegisterBody } from '../schemas/auth.schema';

export async function getUserById(id: string): Promise<UserDocument> {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return user;
}

export async function ensureAdmin({ email, password, name }: RegisterBody): Promise<'created' | 'promoted' | 'unchanged'> {
  // the model trims and lower-cases query values too
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    await User.create({ email, name, passwordHash, role: 'admin' });
    return 'created';
  }
  if (user.role === 'admin') return 'unchanged';
  // Registration does not verify emails, so someone else may own this account.
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists and ADMIN_PASSWORD is not its password');
  }
  await User.updateOne({ _id: user._id }, { $set: { role: 'admin' } });
  return 'promoted';
}
