import type { Request, RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { User } from '../models/user.model';
import { verifyAccessToken } from '../services/token.service';

async function currentUser(req: Request) {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Missing or malformed Authorization header');
  const { sub } = verifyAccessToken(token);
  // The role comes from the database, so a role change applies to tokens already issued.
  const user = await User.findById(sub, { role: 1 }).lean();
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
  return { id: sub, role: user.role };
}

export const authenticate: RequestHandler = async (req, res, next) => {
  try {
    req.user = await currentUser(req);
  } catch (err) {
    if (err instanceof AppError && err.status === 401) res.set('WWW-Authenticate', 'Bearer');
    next(err);
    return;
  }
  next();
};
