import type { UserDto } from '../schemas/user.schema';

interface UserLike {
  _id: { toString(): string };
  email: string;
  name: string;
  role: 'user' | 'admin';
  createdAt: Date;
}

export function toUserDto(user: UserLike): UserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
