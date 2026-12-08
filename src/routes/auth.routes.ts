import { Router, type RequestHandler } from 'express';
import { login, logout, refresh, register } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { loginBody, refreshBody, registerBody } from '../schemas/auth.schema';

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user
 *     description: Creates a user with the role `user`. No tokens are returned; call `/auth/login` next.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RegisterRequest' }
 *           example: { email: fan1@example.com, name: Fan One, password: Password123 }
 *     responses:
 *       '201':
 *         description: User created
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/User' }
 *       '400':
 *         description: Invalid body or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '409':
 *         description: Email is already registered
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '429':
 *         description: Too many attempts
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in with email and password
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LoginRequest' }
 *           example: { email: fan1@example.com, password: Password123 }
 *     responses:
 *       '200':
 *         description: Access token, refresh token and the user
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/LoginResponse' }
 *       '400':
 *         description: Invalid body or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Invalid email or password (same answer for both)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '429':
 *         description: Too many attempts
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Exchange a refresh token for a new token pair
 *     description: >
 *       Each refresh token works once. Presenting one that was already used revokes every refresh
 *       token of that user and answers 401.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RefreshRequest' }
 *           example: { refreshToken: paste the refreshToken from the login response }
 *     responses:
 *       '200':
 *         description: New access and refresh tokens
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/TokenPair' }
 *       '400':
 *         description: Invalid body or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Invalid, expired or already used refresh token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '429':
 *         description: Too many attempts
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Log out by revoking a refresh token
 *     description: Access tokens already issued stay valid until they expire (15 minutes by default).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RefreshRequest' }
 *           example: { refreshToken: paste the refreshToken from the login response }
 *     responses:
 *       '204':
 *         description: Refresh token revoked
 *       '400':
 *         description: Invalid body or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Invalid, expired or unknown refresh token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
export function createAuthRouter(rateLimiter: RequestHandler): Router {
  const router = Router();
  router.post('/register', rateLimiter, validate({ body: registerBody }), register);
  router.post('/login', rateLimiter, validate({ body: loginBody }), login);
  router.post('/refresh', rateLimiter, validate({ body: refreshBody }), refresh);
  router.post('/logout', validate({ body: refreshBody }), logout);
  return router;
}
