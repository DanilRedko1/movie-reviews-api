import { Router } from 'express';
import { create, get, list } from '../controllers/reviews.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { createReviewBody, listReviewsQuery, movieIdParams } from '../schemas/review.schema';

export const reviewsRouter = Router();

/**
 * @openapi
 * /movies/{movieId}/reviews:
 *   post:
 *     tags: [Reviews]
 *     summary: Review a movie as a signed-in user
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: movieId, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateReviewRequest' }
 *           example: { rating: 4, text: Tight plot }
 *     responses:
 *       201:
 *         description: The new review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       400:
 *         description: Malformed movie ID or invalid review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: A valid access token is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Movie not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: The signed-in user already reviewed this movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
reviewsRouter.post('/movies/:movieId/reviews', authenticate, validate({ params: movieIdParams, body: createReviewBody }), create);

/**
 * @openapi
 * /movies/{movieId}/reviews:
 *   get:
 *     tags: [Reviews]
 *     summary: List a movie's reviews, newest first
 *     parameters:
 *       - { name: movieId, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *       - { name: page, in: query, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { name: limit, in: query, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *     responses:
 *       200:
 *         description: A page of reviews
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ReviewPage' }
 *       400:
 *         description: Malformed movie ID or invalid pagination
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Movie not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
reviewsRouter.get('/movies/:movieId/reviews', validate({ params: movieIdParams, query: listReviewsQuery }), list);

/**
 * @openapi
 * /reviews/{id}:
 *   get:
 *     tags: [Reviews]
 *     summary: Get a review by ID
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       200:
 *         description: The review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       400:
 *         description: Malformed review ID
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Review not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
reviewsRouter.get('/reviews/:id', validate({ params: idParams }), get);
