import type { RequestHandler } from 'express';
import { toUserDto } from '../dto/mappers';
import { getUserById } from '../services/users.service';

export const getMe: RequestHandler = async (req, res) => {
  res.json(toUserDto(await getUserById(req.user!.id)));
};
