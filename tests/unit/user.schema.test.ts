import { userDtoSchema } from '../../src/schemas/user.schema';

const dto = {
  id: 'a'.repeat(24),
  email: 'ann@example.com',
  name: 'Ann',
  role: 'user',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('userDtoSchema', () => {
  it('accepts a user DTO', () => {
    expect(userDtoSchema.safeParse(dto).success).toBe(true);
  });

  it('is strict and rejects passwordHash', () => {
    expect(userDtoSchema.safeParse({ ...dto, passwordHash: 'x' }).success).toBe(false);
  });
});
