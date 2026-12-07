import type { RequestHandler } from 'express';
import { toReviewDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { CreateReviewBody, ListReviewsQuery, MovieIdParams, UpdateReviewBody } from '../schemas/review.schema';
import {
  createReview,
  deleteReview,
  getReview,
  listReviews,
  updateReview,
  type ReviewWithAuthor,
} from '../services/reviews.service';

const dto = ({ review, authorName }: ReviewWithAuthor) => toReviewDto(review, authorName);

export const create: RequestHandler = async (req, res) => {
  const { movieId } = getInput<MovieIdParams>(res, 'params');
  res.status(201).json(dto(await createReview(req.user!.id, movieId, getInput<CreateReviewBody>(res, 'body'))));
};

export const list: RequestHandler = async (_req, res) => {
  const { movieId } = getInput<MovieIdParams>(res, 'params');
  const { items, ...meta } = await listReviews(movieId, getInput<ListReviewsQuery>(res, 'query'));
  res.json({ items: items.map(dto), ...meta });
};

export const get: RequestHandler = async (_req, res) => {
  res.json(dto(await getReview(getInput<IdParams>(res, 'params').id)));
};

export const update: RequestHandler = async (req, res) => {
  const { id } = getInput<IdParams>(res, 'params');
  res.json(dto(await updateReview(req.user!, id, getInput<UpdateReviewBody>(res, 'body'))));
};

export const remove: RequestHandler = async (req, res) => {
  await deleteReview(req.user!, getInput<IdParams>(res, 'params').id);
  res.status(204).end();
};
