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
  const user = await User.findOne({ email }); // the model trims and lower-cases query values too
  if (!user) {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    await User.create({ email, name, passwordHash, role: 'admin' });
    return 'created';
  }
  if (user.role === 'admin') return 'unchanged';
  await User.updateOne({ _id: user._id }, { $set: { role: 'admin' } });
  return 'promoted';
}
