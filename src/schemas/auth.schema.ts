import { z } from 'zod';
import { userDtoSchema } from './user.schema';

const byteLength = (s: string) => Buffer.byteLength(s, 'utf8');

// bcrypt only uses the first 72 bytes, so the limit is in bytes, not characters.
const passwordMax = (s: string) => byteLength(s) <= 72;
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const registerBody = z.strictObject({
  email,
  name: z.string().trim().min(1).max(50),
  password: z
    .string()
    .refine((s) => byteLength(s) >= 8, 'Must be at least 8 bytes')
    .refine(passwordMax, 'Must be at most 72 bytes')
    .meta({ description: 'Between 8 and 72 bytes in UTF-8 (bcrypt limit)' }),
});

export const loginBody = z.strictObject({
  email,
  password: z.string().min(1).refine(passwordMax, 'Must be at most 72 bytes'),
});

export const refreshBody = z.strictObject({ refreshToken: z.string().min(1) });

export const tokenPairSchema = z.strictObject({ accessToken: z.string(), refreshToken: z.string() });

export const loginResponseSchema = z.strictObject({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: userDtoSchema,
});

export type RegisterBody = z.infer<typeof registerBody>;
export type LoginBody = z.infer<typeof loginBody>;
export type RefreshBody = z.infer<typeof refreshBody>;
