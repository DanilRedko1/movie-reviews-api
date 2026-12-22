import { type RequestHandler, Router } from 'express';
import { login, logout, refresh, register } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { loginBody, refreshBody, registerBody } from '../schemas/auth.schema';

export function createAuthRouter(rateLimiter: RequestHandler): Router {
  const router = Router();

  /**
   * @openapi
   * /auth/register:
   *   post:
   *     tags: [Auth]
   *     summary: Register a new user
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/RegisterRequest' }
   *           example: { email: fan1@example.com, name: Fan One, password: Password123 }
   *     responses:
   *       201:
   *         description: The new user
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/User' }
   *       400:
   *         description: Invalid input
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       409:
   *         description: Email is already registered
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       429:
   *         description: Too many attempts
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   */
  router.post('/register', rateLimiter, validate({ body: registerBody }), register);

  /**
   * @openapi
   * /auth/login:
   *   post:
   *     tags: [Auth]
   *     summary: Sign in and get a token pair
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/LoginRequest' }
   *           example: { email: fan1@example.com, password: Password123 }
   *     responses:
   *       200:
   *         description: Access token, refresh token and the user
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/LoginResponse' }
   *       400:
   *         description: Invalid input
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       401:
   *         description: Invalid email or password
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       429:
   *         description: Too many attempts
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   */
  router.post('/login', rateLimiter, validate({ body: loginBody }), login);

  /**
   * @openapi
   * /auth/refresh:
   *   post:
   *     tags: [Auth]
   *     summary: Exchange a refresh token for a new pair
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/RefreshRequest' }
   *           example: { refreshToken: paste the refreshToken from the login response }
   *     responses:
   *       200:
   *         description: A new token pair; the old refresh token stops working
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/TokenPair' }
   *       400:
   *         description: Invalid input
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       401:
   *         description: Invalid, expired or reused refresh token
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       429:
   *         description: Too many attempts
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   */
  router.post('/refresh', rateLimiter, validate({ body: refreshBody }), refresh);

  /**
   * @openapi
   * /auth/logout:
   *   post:
   *     tags: [Auth]
   *     summary: Revoke a refresh token
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema: { $ref: '#/components/schemas/RefreshRequest' }
   *           example: { refreshToken: paste the refreshToken from the login response }
   *     responses:
   *       204:
   *         description: The refresh token is revoked
   *       400:
   *         description: Invalid input
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   *       401:
   *         description: Invalid, expired or reused refresh token
   *         content:
   *           application/json:
   *             schema: { $ref: '#/components/schemas/Error' }
   */
  router.post('/logout', validate({ body: refreshBody }), logout);

  return router;
}
