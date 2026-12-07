import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';
import { User } from '../models/user.model';
import { verifyAccessToken } from '../services/token.service';

// Role and existence come from the database on every request, so role changes and
// deleted users take effect at once.
export const authenticate: RequestHandler = async (req, res, next) => {
  try {
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Missing or malformed Authorization header');
    const { sub } = verifyAccessToken(token);
    const user = await User.findById(sub, { role: 1 }).lean();
    if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
    req.user = { id: sub, role: user.role };
    next();
  } catch (err) {
    if (err instanceof AppError && err.status === 401) res.set('WWW-Authenticate', 'Bearer');
    next(err);
  }
};
