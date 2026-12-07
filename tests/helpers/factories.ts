import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { User, type UserDocument } from '../../src/models/user.model';
import { signAccessToken } from '../../src/services/token.service';

export const DEFAULT_PASSWORD = 'correct horse battery';

let counter = 0;

export interface UserOverrides {
  email?: string;
  name?: string;
  password?: string;
  role?: 'user' | 'admin';
}

// Writes straight to the database (no HTTP, no tokens). The email is unique per call.
export async function createUser(overrides: UserOverrides = {}): Promise<{ user: UserDocument; password: string }> {
  counter += 1;
  const password = overrides.password ?? DEFAULT_PASSWORD;
  const user = await User.create({
    email: overrides.email ?? `user${counter}-${Date.now()}@example.com`,
    name: overrides.name ?? `User ${counter}`,
    role: overrides.role ?? 'user',
    passwordHash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
  });
  return { user, password };
}

// A valid access token for the user (pass a UserDocument or an id string).
export function accessTokenFor(user: { id: string } | string): string {
  return signAccessToken(typeof user === 'string' ? user : user.id);
}

// Value for the Authorization header: `Bearer <access token>`.
export function authHeaderFor(user: { id: string } | string): string {
  return `Bearer ${accessTokenFor(user)}`;
}
