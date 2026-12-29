import { z } from 'zod';
import { canonicalObjectId, decimalQueryValue, paginationFields, paginationQuery } from './common.schema';

export const MAX_RELEASE_YEAR = new Date().getFullYear() + 5;
const releaseYear = z.int().min(1888).max(MAX_RELEASE_YEAR);
const genre = z.string().trim().toLowerCase().min(1).max(30);
const personName = z.string().trim().min(1).max(100);

export const createMovieBody = z.strictObject({
  title: z.string().trim().min(1).max(200),
  releaseYear,
  genres: z.array(genre).min(1).max(5).overwrite((list) => [...new Set(list)]),
  director: personName,
  actors: z.array(personName).max(30).optional(),
  description: z.string().max(2000).optional(),
});

export const updateMovieBody = createMovieBody.partial().refine(
  (fields) => Object.values(fields).some((value) => value !== undefined),
  'At least one field is required',
).meta({ minProperties: 1 });

export const listMoviesQuery = z.strictObject({
  q: z.string().trim().max(100).optional(),
  genre: genre.optional(),
  year: decimalQueryValue.pipe(z.coerce.number<string>()).pipe(releaseYear).optional(),
  director: personName.optional(),
  actor: personName.optional(),
  sort: z.enum(['title', 'releaseYear', 'createdAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  ...paginationQuery,
});

export const movieDtoSchema = z.strictObject({
  id: canonicalObjectId,
  title: z.string(),
  releaseYear,
  genres: z.array(z.string()),
  director: z.string(),
  actors: z.array(z.string()),
  description: z.string(),
  createdBy: canonicalObjectId,
  reviewCount: z.int().min(0),
  averageRating: z.number().min(1).max(5).nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const moviePageSchema = z.strictObject({ items: z.array(movieDtoSchema), ...paginationFields });

export type CreateMovieBody = z.infer<typeof createMovieBody>;
export type UpdateMovieBody = z.infer<typeof updateMovieBody>;
export type ListMoviesQuery = z.infer<typeof listMoviesQuery>;
export type MovieDto = z.infer<typeof movieDtoSchema>;
export type MoviePage = z.infer<typeof moviePageSchema>;
