import type { RequestHandler } from 'express';
import { toUserDto } from '../dto/mappers';
import { loginUser, logoutUser, refreshSession, registerUser } from '../services/auth.service';
import type { LoginBody, RefreshBody, RegisterBody } from '../schemas/auth.schema';
import { getInput } from '../middleware/validate';

export const register: RequestHandler = async (_req, res) => {
  const user = await registerUser(getInput<RegisterBody>(res, 'body'));
  res.status(201).json(toUserDto(user));
};

export const login: RequestHandler = async (_req, res) => {
  const { email, password } = getInput<LoginBody>(res, 'body');
  const { user, accessToken, refreshToken } = await loginUser(email, password);
  res.json({ accessToken, refreshToken, user: toUserDto(user) });
};

export const refresh: RequestHandler = async (_req, res) => {
  res.json(await refreshSession(getInput<RefreshBody>(res, 'body').refreshToken));
};

export const logout: RequestHandler = async (_req, res) => {
  await logoutUser(getInput<RefreshBody>(res, 'body').refreshToken);
  res.status(204).end();
};
