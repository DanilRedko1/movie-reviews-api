import { Router } from 'express';
import { create, get } from '../controllers/movies.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { createMovieBody } from '../schemas/movie.schema';

export const moviesRouter = Router();

/**
 * @openapi
 * /movies:
 *   post:
 *     tags: [Movies]
 *     summary: Add a movie to the catalogue
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateMovieRequest' }
 *           example: { title: Heat, releaseYear: 1995, genres: [crime, thriller], director: Michael Mann, actors: [Al Pacino, Robert De Niro], description: A detective hunts a crew of professional thieves. }
 *     responses:
 *       201:
 *         description: The new movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400:
 *         description: Invalid movie data
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: A valid access token is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: A movie with this title and year already exists
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
moviesRouter.post('/', authenticate, validate({ body: createMovieBody }), create);

/**
 * @openapi
 * /movies/{id}:
 *   get:
 *     tags: [Movies]
 *     summary: Get a movie and its rating statistics
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       200:
 *         description: The movie and its rating statistics
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400:
 *         description: Malformed movie ID
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Movie not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
moviesRouter.get('/:id', validate({ params: idParams }), get);
