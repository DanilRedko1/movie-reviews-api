import mongoose from 'mongoose';
import { AppError } from '../errors/AppError';
import { Movie } from '../models/movie.model';
import { Review, type ReviewDocument } from '../models/review.model';
import { User } from '../models/user.model';
import type { CreateReviewBody, ListReviewsQuery, UpdateReviewBody } from '../schemas/review.schema';
import { canModify, type Actor } from './policy';

// authorName is undefined when the author's user document no longer exists.
export interface ReviewWithAuthor {
  review: ReviewDocument;
  authorName: string | undefined;
}

export interface ReviewPage {
  items: ReviewWithAuthor[];
  page: number;
  limit: number;
  total: number;
}

// One query for all authors of the page; the stored author id stays on the review.
async function withAuthors(reviews: ReviewDocument[]): Promise<ReviewWithAuthor[]> {
  const users = await User.find({ _id: { $in: reviews.map((r) => r.author) } }, 'name');
  const names = new Map(users.map((u) => [u.id, u.name]));
  return reviews.map((review) => ({ review, authorName: names.get(review.author.toString()) }));
}

async function assertMovieExists(movieId: string): Promise<void> {
  if (!(await Movie.exists({ _id: movieId }))) throw new AppError(404, 'NOT_FOUND', 'Movie not found');
}

async function findOrThrow(id: string): Promise<ReviewDocument> {
  const review = await Review.findById(id);
  if (!review) throw new AppError(404, 'NOT_FOUND', 'Review not found');
  return review;
}

async function findModifiable(actor: Actor, id: string): Promise<ReviewDocument> {
  const review = await findOrThrow(id);
  if (!canModify(actor, review.author.toString())) {
    throw new AppError(403, 'FORBIDDEN', 'You may only change your own reviews');
  }
  return review;
}

async function one(review: ReviewDocument): Promise<ReviewWithAuthor> {
  return (await withAuthors([review]))[0]!;
}

// No "already reviewed?" pre-check: the unique (movie, author) index decides.
export async function createReview(actorId: string, movieId: string, input: CreateReviewBody): Promise<ReviewWithAuthor> {
  await assertMovieExists(movieId);
  try {
    return await one(await Review.create({ ...input, movie: movieId, author: actorId }));
  } catch (err) {
    if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'You have already reviewed this movie');
    }
    throw err;
  }
}

export async function listReviews(movieId: string, query: ListReviewsQuery): Promise<ReviewPage> {
  await assertMovieExists(movieId);
  const { page, limit } = query;
  const [reviews, total] = await Promise.all([
    Review.find({ movie: movieId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Review.countDocuments({ movie: movieId }),
  ]);
  return { items: await withAuthors(reviews), page, limit, total };
}

export async function getReview(id: string): Promise<ReviewWithAuthor> {
  return one(await findOrThrow(id));
}

export async function updateReview(actor: Actor, id: string, patch: UpdateReviewBody): Promise<ReviewWithAuthor> {
  const review = await findModifiable(actor, id);
  review.set(patch);
  await review.save();
  return one(review);
}

export async function deleteReview(actor: Actor, id: string): Promise<void> {
  const review = await findModifiable(actor, id);
  await review.deleteOne();
}
