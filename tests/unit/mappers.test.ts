import { toUserDto } from '../../src/dto/mappers';
import { User } from '../../src/models/user.model';

describe('toUserDto', () => {
  const user = new User({
    email: 'ann@example.com',
    name: 'Ann',
    passwordHash: 'secret-hash',
    refreshTokenHashes: ['digest'],
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
  });

  it('maps exactly the public fields, dropping password and token data', () => {
    expect(toUserDto(user)).toStrictEqual({
      id: user._id.toString(),
      email: 'ann@example.com',
      name: 'Ann',
      role: 'user',
      createdAt: '2026-01-02T03:04:05.000Z',
    });
  });
});
