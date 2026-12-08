import { Router } from 'express';
import { getMe, updateRole } from '../controllers/users.controller';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/requireRole';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { updateRoleBody } from '../schemas/user.schema';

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
 *
 * /users/{id}/role:
 *   patch:
 *     tags: [Users]
 *     summary: Change a user's role (admin only; not your own)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateRoleRequest' }
 *           example: { role: admin }
 *     responses:
 *       '200':
 *         description: The updated user (setting the current role is a no-op)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/User' }
 *       '400':
 *         description: Malformed id, invalid role or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '403':
 *         description: Caller is not an admin, or is changing their own role
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No user with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
export const usersRouter = Router();
usersRouter.get('/me', authenticate, getMe);
usersRouter.patch(
  '/:id/role',
  authenticate,
  requireRole('admin'),
  validate({ params: idParams, body: updateRoleBody }),
  updateRole,
);
