import { Types } from 'mongoose';
import { toUserDto } from '../../src/dto/mappers';
import { userDtoSchema } from '../../src/schemas/user.schema';

describe('toUserDto', () => {
  const doc = {
    _id: new Types.ObjectId(),
    email: 'a@b.co',
    name: 'Ann',
    role: 'user' as const,
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date(),
    passwordHash: 'secret-hash',
    refreshTokenHashes: ['digest'],
  };

  it('contains exactly id, email, name, role and createdAt', () => {
    const dto = toUserDto(doc);
    expect(Object.keys(dto).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'role']);
    expect(dto).toEqual({
      id: doc._id.toString(),
      email: 'a@b.co',
      name: 'Ann',
      role: 'user',
      createdAt: '2026-01-02T03:04:05.000Z',
    });
    expect(JSON.stringify(dto)).not.toContain('secret-hash');
  });

  it('produces a value the strict DTO schema accepts', () => {
    expect(userDtoSchema.safeParse(toUserDto(doc)).success).toBe(true);
  });
});
