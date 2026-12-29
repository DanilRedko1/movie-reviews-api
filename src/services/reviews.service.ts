import { mongo, type Types } from 'mongoose';
import { AppError } from '../errors/AppError';
import { Movie } from '../models/movie.model';
import { Review } from '../models/review.model';
import { User } from '../models/user.model';
import type { CreateReviewBody, ListReviewsQuery, UpdateReviewBody } from '../schemas/review.schema';
import { type Actor, canModify } from './policy';

async function ensureMovieExists(movieId: string): Promise<void> {
  if (!(await Movie.exists({ _id: movieId }))) {
    throw new AppError(404, 'NOT_FOUND', 'Movie not found');
  }
}

async function getAuthorName(authorId: Types.ObjectId): Promise<string | undefined> {
  const author = await User.findById(authorId, { name: 1 }).lean();
  return author?.name;
}

export async function createReview(actorId: string, movieId: string, input: CreateReviewBody) {
  await ensureMovieExists(movieId);
  try {
    const review = await Review.create({ ...input, movie: movieId, author: actorId });
    return { review, authorName: await getAuthorName(review.author) };
  } catch (err) {
    if (err instanceof mongo.MongoServerError && err.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'You have already reviewed this movie');
    }
    throw err;
  }
}

export async function listReviews(movieId: string, { page, limit }: ListReviewsQuery) {
  await ensureMovieExists(movieId);
  const filter = { movie: movieId };
  const offset = (page - 1) * limit;
  const results = Number.isSafeInteger(offset)
    ? Review.find(filter).sort({ createdAt: -1, _id: -1 }).skip(offset).limit(limit)
    : Promise.resolve([]);
  const [reviews, total] = await Promise.all([results, Review.countDocuments(filter)]);
  const authorIds = [...new Set(reviews.map((review) => review.author.toString()))];
  const authors = authorIds.length
    ? await User.find({ _id: { $in: authorIds } }, { name: 1 }).lean()
    : [];
  const names = new Map(authors.map((author) => [author._id.toString(), author.name]));
  return {
    items: reviews.map((review) => ({ review, authorName: names.get(review.author.toString()) })),
    page,
    limit,
    total,
  };
}

async function findReview(id: string) {
  const review = await Review.findById(id);
  if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found');
  return review;
}

export async function getReview(id: string) {
  const review = await findReview(id);
  return { review, authorName: await getAuthorName(review.author) };
}

async function findModifiable(actor: Actor, id: string) {
  const review = await findReview(id);
  if (!canModify(actor, review.author.toString())) {
    throw new AppError(403, 'FORBIDDEN', 'You may only change your own reviews');
  }
  return review;
}

export async function updateReview(actor: Actor, id: string, patch: UpdateReviewBody) {
  const review = await findModifiable(actor, id);
  review.set(patch);
  await review.save();
  return { review, authorName: await getAuthorName(review.author) };
}

export async function deleteReview(actor: Actor, id: string): Promise<void> {
  const review = await findModifiable(actor, id);
  const { deletedCount } = await Review.deleteOne({ _id: review._id });
  if (!deletedCount) throw new AppError(404, 'NOT_FOUND', 'Review not found');
}
