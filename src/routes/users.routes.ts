import { Router } from 'express';
import { getMe } from '../controllers/users.controller';
import { authenticate } from '../middleware/authenticate';

export const usersRouter = Router();

/**
 * @openapi
 * /users/me:
 *   get:
 *     tags: [Users]
 *     summary: Get the signed-in user
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200:
 *         description: The current user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/User' }
 *       401:
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
usersRouter.get('/me', authenticate, getMe);
