import type { RequestHandler } from 'express';
import { toUserDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { UpdateRoleBody } from '../schemas/user.schema';
import { changeRole, getUserById } from '../services/users.service';

export const getMe: RequestHandler = async (req, res) => {
  res.json(toUserDto(await getUserById(req.user!.id)));
};

export const updateRole: RequestHandler = async (req, res) => {
  const { id } = getInput<IdParams>(res, 'params');
  const { role } = getInput<UpdateRoleBody>(res, 'body');
  res.json(toUserDto(await changeRole(req.user!.id, id, role)));
};
