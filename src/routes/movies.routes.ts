import { Router } from 'express';
import { create, get, list, remove, update } from '../controllers/movies.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { createMovieBody, listMoviesQuery, updateMovieBody } from '../schemas/movie.schema';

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
 * /movies:
 *   get:
 *     tags: [Movies]
 *     summary: Search, filter and browse the movie catalogue
 *     parameters:
 *       - { name: q, in: query, description: Case-insensitive title substring, schema: { type: string, maxLength: 100 } }
 *       - { name: genre, in: query, schema: { type: string, minLength: 1, maxLength: 30 } }
 *       - { name: year, in: query, description: Release year through five years from the current year, schema: { type: integer, minimum: 1888 } }
 *       - { name: director, in: query, description: Case-insensitive director substring, schema: { type: string, minLength: 1, maxLength: 100 } }
 *       - { name: actor, in: query, description: Case-insensitive actor substring, schema: { type: string, minLength: 1, maxLength: 100 } }
 *       - { name: sort, in: query, schema: { type: string, enum: [title, releaseYear, createdAt], default: createdAt } }
 *       - { name: order, in: query, schema: { type: string, enum: [asc, desc], default: desc } }
 *       - { name: page, in: query, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { name: limit, in: query, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *     responses:
 *       200:
 *         description: A page of matching movies and their rating statistics
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/MoviePage' }
 *       400:
 *         description: Invalid search or pagination parameters
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
moviesRouter.get('/', validate({ query: listMoviesQuery }), list);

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

/**
 * @openapi
 * /movies/{id}:
 *   patch:
 *     tags: [Movies]
 *     summary: Update a movie as its creator or an admin
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateMovieRequest' }
 *           example: { description: Updated description. }
 *     responses:
 *       200:
 *         description: The updated movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       400:
 *         description: Malformed movie ID or invalid update
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: A valid access token is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: Only the movie creator or an admin can update it
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Movie not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       409:
 *         description: A movie with this title and year already exists
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
moviesRouter.patch('/:id', authenticate, validate({ params: idParams, body: updateMovieBody }), update);

/**
 * @openapi
 * /movies/{id}:
 *   delete:
 *     tags: [Movies]
 *     summary: Delete a movie as its creator or an admin
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { name: id, in: path, required: true, schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       204:
 *         description: Movie and its reviews deleted
 *       400:
 *         description: Malformed movie ID
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       401:
 *         description: A valid access token is required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       403:
 *         description: Only the movie creator or an admin can delete it
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       404:
 *         description: Movie not found
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
moviesRouter.delete('/:id', authenticate, validate({ params: idParams }), remove);
