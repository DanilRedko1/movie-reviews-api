import type { UserDocument } from '../models/user.model';
import type { UserDto } from '../schemas/user.schema';

// Fields are listed one by one so hashes can never leak into a response.
export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
