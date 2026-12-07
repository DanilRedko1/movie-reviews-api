import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';
import { User, type UserDocument } from '../models/user.model';

export async function getUserById(id: string): Promise<UserDocument> {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return user;
}

export async function changeRole(actorId: string, targetId: string, role: 'user' | 'admin'): Promise<UserDocument> {
  if (actorId === targetId) throw new AppError(403, 'FORBIDDEN', 'You cannot change your own role');
  const user = await User.findByIdAndUpdate(targetId, { role }, { returnDocument: 'after' });
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return user;
}

/** Idempotent: creates the admin, promotes an existing user (password untouched), or does nothing. */
export async function ensureAdmin(input: {
  email: string;
  password: string;
  name: string;
}): Promise<'created' | 'promoted' | 'unchanged'> {
  const email = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (!existing) {
    const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
    await User.create({ email, name: input.name, passwordHash, role: 'admin' });
    return 'created';
  }
  if (existing.role === 'admin') return 'unchanged';
  await User.updateOne({ _id: existing._id }, { role: 'admin' });
  return 'promoted';
}
