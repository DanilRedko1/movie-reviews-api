import type { RequestHandler } from 'express';
import { toMovieDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { CreateMovieBody, ListMoviesQuery, UpdateMovieBody } from '../schemas/movie.schema';
import { createMovie, deleteMovie, getMovie, listMovies, updateMovie } from '../services/movies.service';

export const create: RequestHandler = async (req, res) => {
  const movie = await createMovie(req.user!.id, getInput<CreateMovieBody>(res, 'body'));
  res.status(201).json(toMovieDto(movie));
};

export const list: RequestHandler = async (_req, res) => {
  const { items, ...meta } = await listMovies(getInput<ListMoviesQuery>(res, 'query'));
  res.json({ items: items.map(({ movie, stats }) => toMovieDto(movie, stats)), ...meta });
};

export const get: RequestHandler = async (_req, res) => {
  const { movie, stats } = await getMovie(getInput<IdParams>(res, 'params').id);
  res.json(toMovieDto(movie, stats));
};

export const update: RequestHandler = async (req, res) => {
  const { id } = getInput<IdParams>(res, 'params');
  const { movie, stats } = await updateMovie(req.user!, id, getInput<UpdateMovieBody>(res, 'body'));
  res.json(toMovieDto(movie, stats));
};

export const remove: RequestHandler = async (req, res) => {
  await deleteMovie(req.user!, getInput<IdParams>(res, 'params').id);
  res.status(204).end();
};
