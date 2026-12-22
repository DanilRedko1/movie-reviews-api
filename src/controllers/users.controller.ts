import type { Request, Response } from 'express';
import { toUserDto } from '../dto/mappers';
import { getUserById } from '../services/users.service';

export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await getUserById(req.user!.id); // set by authenticate
  res.json(toUserDto(user));
}
