import mongoose from 'mongoose';
import { AppError } from '../../src/errors/AppError';
import { Movie } from '../../src/models/movie.model';
import { User } from '../../src/models/user.model';
import {
  createMovie as createMovieViaService,
  deleteMovie,
  getMovie,
  listMovies,
  updateMovie,
} from '../../src/services/movies.service';
import type { ListMoviesQuery } from '../../src/schemas/movie.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie, createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const query = (patch: Partial<ListMoviesQuery> = {}): ListMoviesQuery => ({
  page: 1,
  limit: 20,
  sort: 'createdAt',
  order: 'desc',
  ...patch,
});

const base = { title: 'Alien', releaseYear: 1979, genres: ['horror'], director: 'Ridley Scott' };

async function expectConflict(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({
    status: 409,
    code: 'CONFLICT',
    message: 'A movie with this title and year already exists',
  });
}

describe('unique (title, releaseYear) index', () => {
  it('is case-insensitive for the title but not for the year', async () => {
    const { user } = await createUser();
    await createMovieViaService(user.id, base);

    await expectConflict(createMovieViaService(user.id, { ...base, title: 'alien' }));
    await createMovieViaService(user.id, { ...base, releaseYear: 1986 });

    expect(await Movie.countDocuments()).toBe(2);
  });

  it('rejects an update that collides and leaves both movies unchanged', async () => {
    const { user } = await createUser();
    const first = await createMovieViaService(user.id, base);
    const second = await createMovieViaService(user.id, { ...base, title: 'Aliens', releaseYear: 1986 });

    await expectConflict(updateMovie({ id: user.id, role: 'user' }, second.id, { title: 'ALIEN', releaseYear: 1979 }));

    expect((await Movie.findById(second.id))!.title).toBe('Aliens');
    expect((await Movie.findById(first.id))!.title).toBe('Alien');
  });
});

describe('createMovie', () => {
  it('stores the creator from the argument, lower-cased genres and defaults', async () => {
    const { user } = await createUser();
    // De-duplication is the schema's job; the model still trims and lower-cases.
    const movie = await createMovieViaService(user.id, { ...base, genres: [' Horror '] });

    expect(movie.createdBy.toString()).toBe(user.id);
    expect(movie.genres).toEqual(['horror']);
    expect(movie.actors).toEqual([]);
    expect(movie.description).toBe('');
  });
});

describe('getMovie', () => {
  it('returns the movie with zero rating stats', async () => {
    const movie = await createMovie();
    const found = await getMovie(movie.id);
    expect(found.movie.id).toBe(movie.id);
    expect(found.stats).toEqual({ reviewCount: 0, averageRating: null });
  });

  it('throws NOT_FOUND for a well-formed unknown id', async () => {
    await expect(getMovie('64b0c0ffee0000000000aaaa')).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});

describe('save() on a document deleted in between', () => {
  it('throws DocumentNotFoundError, which the error handler maps to 404', async () => {
    const movie = await createMovie();
    const loaded = (await Movie.findById(movie.id))!;
    await Movie.deleteOne({ _id: movie.id });
    loaded.title = 'Renamed';
    await expect(loaded.save()).rejects.toBeInstanceOf(mongoose.Error.DocumentNotFoundError);
  });
});

describe('updateMovie and deleteMovie', () => {
  it('createdBy cannot be changed by an update', async () => {
    const { user: owner } = await createUser();
    const { user: other } = await createUser();
    const movie = await createMovie({ createdBy: owner });

    const patch = { title: 'Renamed', createdBy: other.id } as unknown as Parameters<typeof updateMovie>[2];
    const updated = await updateMovie({ id: owner.id, role: 'user' }, movie.id, patch);

    expect(updated.movie.title).toBe('Renamed');
    expect((await Movie.findById(movie.id))!.createdBy.toString()).toBe(owner.id);
  });

  it('refuses a non-owner and lets an admin through', async () => {
    const movie = await createMovie();
    const { user: other } = await createUser();
    const { user: admin } = await createUser({ role: 'admin' });

    const err = await updateMovie({ id: other.id, role: 'user' }, movie.id, { title: 'X' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect((await Movie.findById(movie.id))!.title).toBe(movie.title);

    await updateMovie({ id: admin.id, role: 'admin' }, movie.id, { title: 'X' });
    expect((await Movie.findById(movie.id))!.title).toBe('X');
  });

  it('answers NOT_FOUND before checking ownership', async () => {
    const { user } = await createUser();
    await expect(deleteMovie({ id: user.id, role: 'user' }, '64b0c0ffee0000000000aaaa')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('deleteMovie removes only that movie', async () => {
    const keep = await createMovie();
    const gone = await createMovie();
    const owner = await User.findById(gone.createdBy);

    await deleteMovie({ id: owner!.id, role: 'user' }, gone.id);

    expect(await Movie.findById(gone.id)).toBeNull();
    expect(await Movie.findById(keep.id)).not.toBeNull();
  });
});

describe('listMovies', () => {
  beforeEach(async () => {
    const { user } = await createUser();
    const owner = { createdBy: user };
    await createMovie({
      ...owner,
      title: 'Alien',
      releaseYear: 1979,
      genres: ['horror', 'sci-fi'],
      director: 'Ridley Scott',
      actors: ['Sigourney Weaver', 'Tom Skerritt'],
    });
    await createMovie({
      ...owner,
      title: 'Aliens',
      releaseYear: 1986,
      genres: ['action', 'sci-fi'],
      director: 'James Cameron',
      actors: ['Sigourney Weaver', 'Michael Biehn'],
    });
    await createMovie({
      ...owner,
      title: 'The Terminator',
      releaseYear: 1984,
      genres: ['action', 'sci-fi'],
      director: 'James Cameron',
      actors: ['Arnold Schwarzenegger'],
    });
    await createMovie({
      ...owner,
      title: 'avatar',
      releaseYear: 2009,
      genres: ['fantasy'],
      director: 'James Cameron',
      actors: [],
    });
    await createMovie({ ...owner, title: 'Dots.*Star', releaseYear: 2000, genres: ['drama'], director: 'Nobody' });
  });

  const titles = async (patch: Partial<ListMoviesQuery> = {}) =>
    (await listMovies(query({ sort: 'title', order: 'asc', ...patch }))).items.map((i) => i.movie.title);

  it('returns everything with page metadata when no filter is given', async () => {
    const page = await listMovies(query());
    expect(page).toMatchObject({ page: 1, limit: 20, total: 5 });
    expect(page.items).toHaveLength(5);
    expect(page.items[0]!.stats).toEqual({ reviewCount: 0, averageRating: null });
  });

  it('q matches a case-insensitive substring of the title', async () => {
    expect(await titles({ q: 'ALIEN' })).toEqual(['Alien', 'Aliens']);
  });

  it('q treats regex characters literally', async () => {
    expect(await titles({ q: '.*' })).toEqual(['Dots.*Star']);
    expect(await titles({ q: '(' })).toEqual([]);
  });

  it('genre matches exactly', async () => {
    expect(await titles({ genre: 'action' })).toEqual(['Aliens', 'The Terminator']);
    expect(await titles({ genre: 'act' })).toEqual([]);
  });

  it('year matches the release year', async () => {
    expect(await titles({ year: 1984 })).toEqual(['The Terminator']);
  });

  it('director matches a case-insensitive substring', async () => {
    expect(await titles({ director: 'cameron' })).toEqual(['Aliens', 'avatar', 'The Terminator']);
  });

  it('actor matches a case-insensitive substring of any actor', async () => {
    expect(await titles({ actor: 'weaver' })).toEqual(['Alien', 'Aliens']);
    expect(await titles({ actor: 'biehn' })).toEqual(['Aliens']);
  });

  it('combines filters with AND', async () => {
    expect(await titles({ genre: 'sci-fi', director: 'cameron' })).toEqual(['Aliens', 'The Terminator']);
    expect(await titles({ q: 'alien', year: 1986 })).toEqual(['Aliens']);
  });

  it('sorts titles case-insensitively in both directions', async () => {
    expect(await titles()).toEqual(['Alien', 'Aliens', 'avatar', 'Dots.*Star', 'The Terminator']);
    expect(await titles({ order: 'desc' })).toEqual(['The Terminator', 'Dots.*Star', 'avatar', 'Aliens', 'Alien']);
  });

  it('defaults to newest first', async () => {
    const names = (await listMovies(query())).items.map((i) => i.movie.title);
    expect(names).toEqual(['Dots.*Star', 'avatar', 'The Terminator', 'Aliens', 'Alien']);
  });
});

describe('listMovies pagination', () => {
  it('pages are stable with _id as the tiebreak and total counts every match', async () => {
    const { user } = await createUser();
    const made = [];
    for (let i = 0; i < 5; i += 1) made.push(await createMovie({ createdBy: user, releaseYear: 1990 }));
    await createMovie({ createdBy: user, releaseYear: 2001 });

    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      const result = await listMovies(query({ year: 1990, sort: 'releaseYear', order: 'asc', limit: 2, page }));
      expect(result).toMatchObject({ page, limit: 2, total: 5 });
      seen.push(...result.items.map((i) => i.movie.id));
    }

    expect(seen).toEqual(made.map((m) => m.id));
  });

  it('a page past the end is empty but still reports the total', async () => {
    await createMovie();
    expect(await listMovies(query({ page: 5 }))).toMatchObject({ items: [], total: 1, page: 5 });
  });
});
