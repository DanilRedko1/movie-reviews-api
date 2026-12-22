import { Router } from 'express';
import { login, register } from '../controllers/auth.controller';
import { validate } from '../middleware/validate';
import { loginBody, registerBody } from '../schemas/auth.schema';

export function createAuthRouter(): Router {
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
   */
  router.post('/register', validate({ body: registerBody }), register);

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
   */
  router.post('/login', validate({ body: loginBody }), login);

  return router;
}
