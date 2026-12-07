import type { RequestHandler } from 'express';
import { AppError } from '../errors/AppError';

// Use after `authenticate`, which fills req.user from the database.
export function requireRole(role: 'admin'): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
    if (req.user.role !== role) return next(new AppError(403, 'FORBIDDEN', 'Admin role required'));
    next();
  };
}
