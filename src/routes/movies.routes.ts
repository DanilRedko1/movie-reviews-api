import { Router } from 'express';
import { create, get, list, remove, update } from '../controllers/movies.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { idParams } from '../schemas/common.schema';
import { createMovieBody, listMoviesQuery, updateMovieBody } from '../schemas/movie.schema';

/**
 * @openapi
 * /movies:
 *   get:
 *     tags: [Movies]
 *     summary: Search and list movies
 *     description: >
 *       Public. Every filter is optional and filters combine with AND. `q`, `director` and `actor`
 *       are case-insensitive substring matches; `genre` and `year` match exactly. Each movie carries
 *       its `reviewCount` and `averageRating`.
 *     parameters:
 *       - { in: query, name: q, description: Substring of the title, schema: { type: string, minLength: 1, maxLength: 100 } }
 *       - { in: query, name: genre, description: Exact genre (compared lower-case), schema: { type: string, minLength: 1, maxLength: 30 } }
 *       - { in: query, name: year, description: Release year, schema: { type: integer } }
 *       - { in: query, name: director, description: Substring of the director, schema: { type: string, minLength: 1, maxLength: 100 } }
 *       - { in: query, name: actor, description: Substring of any actor, schema: { type: string, minLength: 1, maxLength: 100 } }
 *       - { in: query, name: sort, schema: { type: string, enum: [title, releaseYear, createdAt], default: createdAt } }
 *       - { in: query, name: order, schema: { type: string, enum: [asc, desc], default: desc } }
 *       - { in: query, name: page, schema: { type: integer, minimum: 1, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *     responses:
 *       '200':
 *         description: One page of movies; `total` counts every match, not only this page
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/MoviePage' }
 *       '400':
 *         description: Invalid or unknown query parameter
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   post:
 *     tags: [Movies]
 *     summary: Create a movie
 *     description: The creator is the signed-in user. A second movie with the same title and year (ignoring case) is refused.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateMovieRequest' }
 *           example:
 *             title: Heat
 *             releaseYear: 1995
 *             genres: [crime, thriller]
 *             director: Michael Mann
 *             actors: [Al Pacino, Robert De Niro]
 *             description: A detective hunts a crew of professional thieves.
 *     responses:
 *       '201':
 *         description: Movie created
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       '400':
 *         description: Invalid body or unknown field (for example `createdBy`)
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '401':
 *         description: Missing, invalid or expired access token
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '409':
 *         description: A movie with this title and year already exists
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 * /movies/{id}:
 *   get:
 *     tags: [Movies]
 *     summary: Get one movie
 *     parameters:
 *       - { in: path, name: id, required: true, description: Movie id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       '200':
 *         description: The movie with its review count and average rating
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
 *       '400':
 *         description: Malformed id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No movie with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   patch:
 *     tags: [Movies]
 *     summary: Update a movie
 *     description: Partial update by the creator or an admin. Send at least one field.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, description: Movie id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateMovieRequest' }
 *           example: { description: Updated description. }
 *     responses:
 *       '200':
 *         description: The updated movie
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Movie' }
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
 *         description: Signed in but neither the creator nor an admin
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No movie with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '409':
 *         description: Another movie already has this title and year
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   delete:
 *     tags: [Movies]
 *     summary: Delete a movie
 *     description: Allowed for the creator or an admin.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, description: Movie id (24 hex characters), schema: { type: string, pattern: '^[0-9a-fA-F]{24}$' } }
 *     responses:
 *       '204':
 *         description: Movie deleted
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
 *         description: Signed in but neither the creator nor an admin
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *       '404':
 *         description: No movie with this id
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 */
export const moviesRouter = Router();
moviesRouter.get('/', validate({ query: listMoviesQuery }), list);
moviesRouter.post('/', authenticate, validate({ body: createMovieBody }), create);
moviesRouter.get('/:id', validate({ params: idParams }), get);
moviesRouter.patch('/:id', authenticate, validate({ params: idParams, body: updateMovieBody }), update);
moviesRouter.delete('/:id', authenticate, validate({ params: idParams }), remove);
