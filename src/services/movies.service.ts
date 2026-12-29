import { mongo } from 'mongoose';
import { AppError } from '../errors/AppError';
import { Movie } from '../models/movie.model';
import type { CreateMovieBody } from '../schemas/movie.schema';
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
