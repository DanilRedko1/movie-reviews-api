import { AppError } from '../errors/AppError';
import { User, type UserDocument } from '../models/user.model';

export async function getUserById(id: string): Promise<UserDocument> {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');
  return user;
}
