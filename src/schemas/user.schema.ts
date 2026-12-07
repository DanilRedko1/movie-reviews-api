import { z } from 'zod';

export const userDtoSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/),
  email: z.string(),
  name: z.string(),
  role: z.enum(['user', 'admin']),
  createdAt: z.iso.datetime(),
});

export const updateRoleBody = z.strictObject({ role: z.enum(['user', 'admin']) });

export type UpdateRoleBody = z.infer<typeof updateRoleBody>;
export type UserDto = z.infer<typeof userDtoSchema>;
