import { Router } from 'express';
import { getMe } from '../controllers/users.controller';
import { authenticate } from '../middleware/authenticate';

/**
 * @openapi
 * /users/me:
 *   get:
 *     tags: [Users]
 *     summary: Get the signed-in user
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       '200':
 *         description: The signed-in user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/User' }
 *       '401':
 *         description: Missing, invalid or expired access token (`TOKEN_EXPIRED` when expired)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
export const usersRouter = Router();
usersRouter.get('/me', authenticate, getMe);
