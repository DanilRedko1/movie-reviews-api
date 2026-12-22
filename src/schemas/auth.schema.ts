import { z } from 'zod';
import { userDtoSchema } from './user.schema';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const bytes = (s: string) => Buffer.byteLength(s, 'utf8');
const atMost72Bytes = (s: string) => bytes(s) <= 72;
const tooLong = 'Must be at most 72 bytes';

export const registerBody = z.strictObject({
  email,
  name: z.string().trim().min(1).max(50),
  password: z
    .string()
    .refine((s) => bytes(s) >= 8, 'Must be at least 8 bytes')
    .refine(atMost72Bytes, tooLong)
    .meta({ description: 'Between 8 and 72 bytes in UTF-8 (bcrypt limit)' }),
});

export const loginBody = z.strictObject({
  email,
  password: z.string().min(1).refine(atMost72Bytes, tooLong),
});

export const refreshBody = z.strictObject({ refreshToken: z.string().min(1) });

export const tokenPairSchema = z.strictObject({ accessToken: z.string(), refreshToken: z.string() });

export const loginResponseSchema = tokenPairSchema.extend({ user: userDtoSchema });

export type RegisterBody = z.infer<typeof registerBody>;
export type LoginBody = z.infer<typeof loginBody>;
export type RefreshBody = z.infer<typeof refreshBody>;
