import type { Request, Response } from 'express';
import { toMovieDto } from '../dto/mappers';
import { getInput } from '../middleware/validate';
import type { IdParams } from '../schemas/common.schema';
import type { CreateMovieBody, ListMoviesQuery, UpdateMovieBody } from '../schemas/movie.schema';
import { createMovie, deleteMovie, getMovie, listMovies, updateMovie } from '../services/movies.service';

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

export async function update(req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  const patch = getInput<UpdateMovieBody>(res, 'body');
  const { movie, stats } = await updateMovie(req.user!, id, patch);
  res.json(toMovieDto(movie, stats));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const { id } = getInput<IdParams>(res, 'params');
  await deleteMovie(req.user!, id);
  res.status(204).send();
}
