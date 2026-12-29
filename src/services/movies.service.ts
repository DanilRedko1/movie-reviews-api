import { mongo, type QueryFilter } from 'mongoose';
import { AppError } from '../errors/AppError';
import { type IMovie, Movie, MOVIE_COLLATION } from '../models/movie.model';
import type { CreateMovieBody, ListMoviesQuery, UpdateMovieBody } from '../schemas/movie.schema';
import { type Actor, canModify } from './policy';
import { NO_RATINGS } from './ratings.service';

function handleDuplicateMovie(err: unknown): never {
  if (err instanceof mongo.MongoServerError && err.code === 11000) {
    throw new AppError(409, 'CONFLICT', 'A movie with this title and year already exists');
  }
  throw err;
}

export async function createMovie(actorId: string, input: CreateMovieBody) {
  try {
    return await Movie.create({ ...input, createdBy: actorId });
  } catch (err) {
    handleDuplicateMovie(err);
  }
}

async function findMovie(id: string) {
  const movie = await Movie.findById(id);
  if (!movie) throw new AppError(404, 'NOT_FOUND', 'Movie not found');
  return movie;
}

export async function getMovie(id: string) {
  return { movie: await findMovie(id), stats: NO_RATINGS };
}

export async function listMovies({ q, genre, year, director, actor, sort, order, page, limit }: ListMoviesQuery) {
  const filter: QueryFilter<IMovie> = {};
  // shortcut: unanchored regex scans the collection; add a text index if the catalogue grows large
  const contains = (value: string) => ({ $regex: value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'), $options: 'i' });
  if (q) filter.title = contains(q);
  if (genre) filter.genres = genre;
  if (year !== undefined) filter.releaseYear = year;
  if (director) filter.director = contains(director);
  if (actor) filter.actors = contains(actor);

  const direction = order === 'asc' ? 1 : -1;
  const offset = (page - 1) * limit;
  // An offset beyond safe integer precision is already past any practical catalogue.
  const movies = Number.isSafeInteger(offset)
    ? Movie.find(filter).collation(MOVIE_COLLATION).sort({ [sort]: direction, _id: direction }).skip(offset).limit(limit)
    : Promise.resolve([]);
  const [results, total] = await Promise.all([
    movies,
    Movie.countDocuments(filter).collation(MOVIE_COLLATION),
  ]);
  return { items: results.map((movie) => ({ movie, stats: NO_RATINGS })), page, limit, total };
}

async function findModifiable(actor: Actor, id: string) {
  const movie = await findMovie(id);
  if (!canModify(actor, movie.createdBy.toString())) {
    throw new AppError(403, 'FORBIDDEN', 'You may only change your own movies');
  }
  return movie;
}

export async function updateMovie(actor: Actor, id: string, patch: UpdateMovieBody) {
  const movie = await findModifiable(actor, id);
  movie.set(patch);
  try {
    await movie.save();
  } catch (err) {
    handleDuplicateMovie(err);
  }
  return { movie, stats: NO_RATINGS };
}

export async function deleteMovie(actor: Actor, id: string): Promise<void> {
  const movie = await findModifiable(actor, id);
  const { deletedCount } = await Movie.deleteOne({ _id: movie._id });
  if (!deletedCount) throw new AppError(404, 'NOT_FOUND', 'Movie not found');
}
