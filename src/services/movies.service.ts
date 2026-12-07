import mongoose, { type QueryFilter } from 'mongoose';
import { AppError } from '../errors/AppError';
import { Movie, type IMovie, type MovieDocument } from '../models/movie.model';
import { Review } from '../models/review.model';
import type { CreateMovieBody, ListMoviesQuery, UpdateMovieBody } from '../schemas/movie.schema';
import { canModify, type Actor } from './policy';
import { getRatingStats, NO_RATINGS, type RatingStats } from './ratings.service';

export interface MovieWithStats {
  movie: MovieDocument;
  stats: RatingStats;
}

export interface MoviePage {
  items: MovieWithStats[];
  page: number;
  limit: number;
  total: number;
}

const titleCollation = { locale: 'en', strength: 2 } as const;

const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contains = (text: string) => ({ $regex: escapeRegex(text), $options: 'i' });

async function save(movie: MovieDocument): Promise<void> {
  try {
    await movie.save();
  } catch (err) {
    if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'A movie with this title and year already exists');
    }
    throw err;
  }
}

async function findOrThrow(id: string): Promise<MovieDocument> {
  const movie = await Movie.findById(id);
  if (!movie) throw new AppError(404, 'NOT_FOUND', 'Movie not found');
  return movie;
}

async function findModifiable(actor: Actor, id: string): Promise<MovieDocument> {
  const movie = await findOrThrow(id);
  if (!canModify(actor, movie.createdBy.toString())) {
    throw new AppError(403, 'FORBIDDEN', 'You may only change your own movies');
  }
  return movie;
}

// A new movie has no reviews, so it needs no rating lookup.
export async function createMovie(actorId: string, input: CreateMovieBody): Promise<MovieDocument> {
  const movie = new Movie({ ...input, createdBy: actorId });
  await save(movie);
  return movie;
}

export async function getMovie(id: string): Promise<MovieWithStats> {
  const movie = await findOrThrow(id);
  const stats = await getRatingStats([movie.id]);
  return { movie, stats: stats.get(movie.id) ?? NO_RATINGS };
}

export async function listMovies(query: ListMoviesQuery): Promise<MoviePage> {
  const { q, genre, year, director, actor, sort, order, page, limit } = query;
  // shortcut: unanchored, case-insensitive regex cannot use an index, so search scans the collection;
  // switch to a text index or Atlas Search when the catalogue outgrows a few thousand movies.
  const filter: QueryFilter<IMovie> = {
    ...(q && { title: contains(q) }),
    ...(genre && { genres: genre }),
    ...(year !== undefined && { releaseYear: year }),
    ...(director && { director: contains(director) }),
    ...(actor && { actors: contains(actor) }),
  };
  const direction = order === 'asc' ? 1 : -1;

  const [movies, total] = await Promise.all([
    Movie.find(filter)
      .sort({ [sort]: direction, _id: direction })
      .collation(titleCollation)
      .skip((page - 1) * limit)
      .limit(limit),
    Movie.countDocuments(filter),
  ]);
  const stats = await getRatingStats(movies.map((m) => m.id));
  return {
    items: movies.map((movie) => ({ movie, stats: stats.get(movie.id) ?? NO_RATINGS })),
    page,
    limit,
    total,
  };
}

export async function updateMovie(actor: Actor, id: string, patch: UpdateMovieBody): Promise<MovieWithStats> {
  const movie = await findModifiable(actor, id);
  movie.set(patch);
  await save(movie);
  const stats = await getRatingStats([movie.id]);
  return { movie, stats: stats.get(movie.id) ?? NO_RATINGS };
}

export async function deleteMovie(actor: Actor, id: string): Promise<void> {
  const movie = await findModifiable(actor, id);
  await movie.deleteOne();
  // shortcut: no transaction (needs a replica set), so a review created in the same instant as the
  // delete can be left orphaned; it is unreachable through movie routes. Upgrade to a transaction
  // once the deployment runs a replica set.
  await Review.deleteMany({ movie: movie._id });
}
