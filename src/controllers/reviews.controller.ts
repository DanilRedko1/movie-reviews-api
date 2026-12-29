import type { Request, Response } from 'express';
import { toReviewDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { CreateReviewBody, ListReviewsQuery, MovieIdParams, UpdateReviewBody } from '../schemas/review.schema';
import { createReview, deleteReview, getReview, listReviews, updateReview } from '../services/reviews.service';

export async function create(req: Request, res: Response): Promise<void> {
  const { movieId } = getInput<MovieIdParams>(res, 'params');
  const body = getInput<CreateReviewBody>(res, 'body');
  const { review, authorName } = await createReview(req.user!.id, movieId, body);
  res.status(201).json(toReviewDto(review, authorName));
}

export async function list(_req: Request, res: Response): Promise<void> {
  const { movieId } = getInput<MovieIdParams>(res, 'params');
  const query = getInput<ListReviewsQuery>(res, 'query');
  const { items, ...page } = await listReviews(movieId, query);
  res.json({ items: items.map(({ review, authorName }) => toReviewDto(review, authorName)), ...page });
}

export async function get(_req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  const { review, authorName } = await getReview(id);
  res.json(toReviewDto(review, authorName));
}

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  const patch = getInput<UpdateReviewBody>(res, 'body');
  const { review, authorName } = await updateReview(req.user!, id, patch);
  res.json(toReviewDto(review, authorName));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  await deleteReview(req.user!, id);
  res.status(204).send();
}
