import type { Request, Response } from 'express';
import { toMovieDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { CreateMovieBody, ListMoviesQuery } from '../schemas/movie.schema';
import { createMovie, getMovie, listMovies } from '../services/movies.service';

export async function create(req: Request, res: Response): Promise<void> {
  const input = getInput<CreateMovieBody>(res, 'body');
  const movie = await createMovie(req.user!.id, input);
  res.status(201).json(toMovieDto(movie));
}

export async function get(_req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  const { movie, stats } = await getMovie(id);
  res.json(toMovieDto(movie, stats));
}

export async function list(_req: Request, res: Response): Promise<void> {
  const query = getInput<ListMoviesQuery>(res, 'query');
  const { items, ...page } = await listMovies(query);
  res.json({ items: items.map(({ movie, stats }) => toMovieDto(movie, stats)), ...page });
}
