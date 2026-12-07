import { z } from 'zod';

export const userDtoSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/),
  email: z.string(),
  name: z.string(),
  role: z.enum(['user', 'admin']),
  createdAt: z.iso.datetime(),
});

export type UserDto = z.infer<typeof userDtoSchema>;
