import { z } from 'zod';
import { canonicalObjectId, objectId, paginationFields, paginationQuery } from './common.schema';

const ratingError = 'Must be an integer between 1 and 5';
const rating = z.int(ratingError).min(1, ratingError).max(5, ratingError);
const text = z.string().trim().min(1).max(2000);

export const movieIdParams = z.strictObject({ movieId: objectId });
export const createReviewBody = z.strictObject({ rating, text });
export const updateReviewBody = createReviewBody.partial().refine(
  (fields) => Object.values(fields).some((value) => value !== undefined),
  'At least one field is required',
).meta({ minProperties: 1 });
export const listReviewsQuery = z.strictObject(paginationQuery);

export const reviewDtoSchema = z.strictObject({
  id: canonicalObjectId,
  movieId: canonicalObjectId,
  author: z.strictObject({ id: canonicalObjectId, name: z.string() }),
  rating,
  text,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const reviewPageSchema = z.strictObject({ items: z.array(reviewDtoSchema), ...paginationFields });

export type MovieIdParams = z.infer<typeof movieIdParams>;
export type CreateReviewBody = z.infer<typeof createReviewBody>;
export type UpdateReviewBody = z.infer<typeof updateReviewBody>;
export type ListReviewsQuery = z.infer<typeof listReviewsQuery>;
export type ReviewDto = z.infer<typeof reviewDtoSchema>;
export type ReviewPage = z.infer<typeof reviewPageSchema>;
