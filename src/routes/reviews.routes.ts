import { Router } from 'express';
import { create, get, list, remove, update } from '../controllers/reviews.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { createReviewBody, listReviewsQuery, movieIdParams, updateReviewBody } from '../schemas/review.schema';

/**
 * @openapi
 * /movies/{movieId}/reviews:
 *   get:
 *     tags: [Reviews]
 *     summary: List the reviews of a movie
 *     description: Public. Newest first.
 *     parameters:
 *       - { in: path, name: movieId, required: true, description: Movie id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *     responses:
 *       '200':
 *         description: One page of reviews; `total` counts every review of the movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ReviewPage' }
 *       '400':
 *         description: Malformed movie id, or invalid or unknown query parameter
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No movie with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   post:
 *     tags: [Reviews]
 *     summary: Review a movie
 *     description: The author is the signed-in user. Each user may review a movie once.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: movieId, required: true, description: Movie id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateReviewRequest' }
 *           example: { rating: 4, text: Tight plot }
 *     responses:
 *       '201':
 *         description: Review created
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       '400':
 *         description: Malformed movie id, invalid body or unknown field (for example `author`)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No movie with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '409':
 *         description: The caller has already reviewed this movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 * /reviews/{id}:
 *   get:
 *     tags: [Reviews]
 *     summary: Get one review
 *     parameters:
 *       - { in: path, name: id, required: true, description: Review id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       '200':
 *         description: The review; a deleted author shows as "Deleted user"
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       '400':
 *         description: Malformed id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No review with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   patch:
 *     tags: [Reviews]
 *     summary: Update a review
 *     description: Partial update (`rating`, `text`) by the review's author or an admin. Send at least one field.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, description: Review id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateReviewRequest' }
 *           example: { rating: 5 }
 *     responses:
 *       '200':
 *         description: The updated review
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Review' }
 *       '400':
 *         description: Malformed id, empty body, invalid field or unknown field
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '403':
 *         description: Signed in but neither the author nor an admin
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No review with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   delete:
 *     tags: [Reviews]
 *     summary: Delete a review
 *     description: Allowed for the review's author or an admin.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, description: Review id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       '204':
 *         description: Review deleted
 *       '400':
 *         description: Malformed id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '403':
 *         description: Signed in but neither the author nor an admin
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No review with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
// Mounted at the app root: the nested /movies/:movieId/reviews paths are written in full, so no
// mergeParams is needed and :movieId reaches validate directly.
export const reviewsRouter = Router();
reviewsRouter.get('/movies/:movieId/reviews', validate({ params: movieIdParams, query: listReviewsQuery }), list);
reviewsRouter.post(
  '/movies/:movieId/reviews',
  authenticate,
  validate({ params: movieIdParams, body: createReviewBody }),
  create,
);
reviewsRouter.get('/reviews/:id', validate({ params: idParams }), get);
reviewsRouter.patch('/reviews/:id', authenticate, validate({ params: idParams, body: updateReviewBody }), update);
reviewsRouter.delete('/reviews/:id', authenticate, validate({ params: idParams }), remove);
