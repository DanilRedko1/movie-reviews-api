import type { Request, Response } from 'express';
import { toUserDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { LoginBody, RefreshBody, RegisterBody } from '../schemas/auth.schema';
import { loginUser, logoutUser, refreshSession, registerUser } from '../services/auth.service';

export async function register(_req: Request, res: Response): Promise<void> {
  const user = await registerUser(getInput<RegisterBody>(res, 'body'));
  res.status(201).json(toUserDto(user));
}

export async function login(_req: Request, res: Response): Promise<void> {
  const { email, password } = getInput<LoginBody>(res, 'body');
  const { user, ...tokens } = await loginUser(email, password);
  res.json({ ...tokens, user: toUserDto(user) });
}

export async function refresh(_req: Request, res: Response): Promise<void> {
  const { refreshToken } = getInput<RefreshBody>(res, 'body');
  res.json(await refreshSession(refreshToken));
}

export async function logout(_req: Request, res: Response): Promise<void> {
  const { refreshToken } = getInput<RefreshBody>(res, 'body');
  await logoutUser(refreshToken);
  res.status(204).end();
}
