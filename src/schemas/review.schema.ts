import { z } from 'zod';
import { objectId } from './common.schema';

export const movieIdParams = z.strictObject({ movieId: objectId });

const ratingMessage = 'Must be an integer between 1 and 5';

const reviewFields = {
  rating: z.int(ratingMessage).min(1, ratingMessage).max(5, ratingMessage),
  text: z.string().trim().min(1).max(2000),
};

export const createReviewBody = z.strictObject(reviewFields);

export const updateReviewBody = z
  .strictObject(reviewFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'At least one field is required');

export const listReviewsQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const reviewDtoSchema = z.strictObject({
  id: objectId,
  movieId: objectId,
  author: z.strictObject({ id: objectId, name: z.string() }),
  rating: z.int().min(1).max(5),
  text: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const reviewPageSchema = z.strictObject({
  items: z.array(reviewDtoSchema),
  page: z.int().min(1),
  limit: z.int().min(1),
  total: z.int().min(0),
});

export type MovieIdParams = z.infer<typeof movieIdParams>;
export type CreateReviewBody = z.infer<typeof createReviewBody>;
export type UpdateReviewBody = z.infer<typeof updateReviewBody>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;
export type ReviewDto = z.infer<typeof reviewDtoSchema>;
