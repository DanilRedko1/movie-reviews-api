import { z } from 'zod';
import { objectId } from './common.schema';

const MIN_YEAR = 1888;
const YEARS_AHEAD = 5;

// Normalising uses checks (trim, toLowerCase, overwrite), not transforms, so z.toJSONSchema can
// still describe these schemas for Swagger.
const genre = z.string().trim().toLowerCase().min(1).max(30);

const movieFields = {
  title: z.string().trim().min(1).max(200),
  // The upper bound is read from the clock on every validation, never frozen at import.
  releaseYear: z
    .int()
    .min(MIN_YEAR)
    .refine((y) => y <= new Date().getFullYear() + YEARS_AHEAD, `Must not be more than ${YEARS_AHEAD} years ahead`)
    .meta({ description: `Integer from ${MIN_YEAR} to the current year plus ${YEARS_AHEAD}` }),
  genres: z
    .array(genre)
    .min(1)
    .max(5)
    .overwrite((list) => [...new Set(list)])
    .meta({ description: '1 to 5 genres, stored trimmed, lower-case and without duplicates' }),
  director: z.string().trim().min(1).max(100),
  actors: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  description: z.string().max(2000).optional(),
};

export const createMovieBody = z.strictObject(movieFields);

export const updateMovieBody = z
  .strictObject(movieFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'At least one field is required');

export const listMoviesQuery = z.strictObject({
  q: z.string().trim().min(1).max(100).optional(),
  genre: genre.optional(),
  year: z.coerce.number().int().optional(),
  director: z.string().trim().min(1).max(100).optional(),
  actor: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(['title', 'releaseYear', 'createdAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const movieDtoSchema = z.strictObject({
  id: objectId,
  title: z.string(),
  releaseYear: z.int(),
  genres: z.array(z.string()),
  director: z.string(),
  actors: z.array(z.string()),
  description: z.string(),
  createdBy: objectId,
  reviewCount: z.int().min(0),
  averageRating: z.number().min(1).max(5).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const moviePageSchema = z.strictObject({
  items: z.array(movieDtoSchema),
  page: z.int().min(1),
  limit: z.int().min(1),
  total: z.int().min(0),
});

export type CreateMovieBody = z.infer<typeof createMovieBody>;
export type UpdateMovieBody = z.infer<typeof updateMovieBody>;
export type ListMoviesQuery = z.infer<typeof listMoviesQuery>;
export type MovieDto = z.infer<typeof movieDtoSchema>;
