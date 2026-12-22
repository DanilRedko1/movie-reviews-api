import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { type IUser, User } from '../../src/models/user.model';

export const DEFAULT_PASSWORD = 'correct horse battery';

export async function createUser(overrides: Partial<IUser> & { password?: string } = {}) {
  const { password = DEFAULT_PASSWORD, ...fields } = overrides;
  const user = await User.create({
    email: `user-${randomUUID()}@example.com`,
    name: 'Test User',
    passwordHash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
    ...fields,
  });
  return { user, password };
}
