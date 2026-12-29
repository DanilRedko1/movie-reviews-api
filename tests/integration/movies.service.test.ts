import mongoose, { Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { createMovieBody, listMoviesQuery } from '../../src/schemas/movie.schema';
import { createMovie, deleteMovie, getMovie, listMovies, updateMovie } from '../../src/services/movies.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie as movieFixture, createReview, createUser } from '../helpers/factories';

const input = { title: 'Heat', releaseYear: 1995, genres: ['crime'], director: 'Michael Mann' };
const missingId = () => new Types.ObjectId().toString();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('createMovie', () => {
  it('stores the creator and normalized genres', async () => {
    const { user } = await createUser();
    const body = createMovieBody.parse({ ...input, genres: [' Crime ', 'crime', 'Thriller'] });
    const movie = await createMovie(user.id, body);
    const stored = await Movie.findById(movie.id).orFail();
    expect(stored.createdBy.equals(user._id)).toBe(true);
    expect(stored.genres).toEqual(['crime', 'thriller']);
  });

  it('enforces case-insensitive title uniqueness within a release year', async () => {
    const { user } = await createUser();
    await createMovie(user.id, input);
    await expect(createMovie(user.id, { ...input, title: 'HEAT' })).rejects.toMatchObject({
      status: 409, message: 'A movie with this title and year already exists',
    });
    await expect(createMovie(user.id, { ...input, title: 'HEAT', releaseYear: 2000 }))
      .resolves.toMatchObject({ title: 'HEAT', releaseYear: 2000 });
  });
});

describe('getMovie', () => {
  it('returns the movie and empty rating statistics', async () => {
    const movie = await movieFixture();
    const result = await getMovie(movie.id);
    expect(result.movie.id).toBe(movie.id);
    expect(result.stats).toEqual({ reviewCount: 0, averageRating: null });
  });

  it('returns not found for a missing movie', async () => {
    await expect(getMovie(missingId())).rejects.toMatchObject({ status: 404, message: 'Movie not found' });
  });
});

it('fails when saving changes to a movie deleted after it was loaded', async () => {
  const movie = await movieFixture();
  const loaded = await Movie.findById(movie.id).orFail();
  await Movie.deleteOne({ _id: movie._id });
  loaded.description = 'Updated description';
  await expect(loaded.save()).rejects.toBeInstanceOf(mongoose.Error.DocumentNotFoundError);
});

describe('listMovies', () => {
  const list = (query: Record<string, string> = {}) => listMovies(listMoviesQuery.parse(query));

  it('matches title substrings case-insensitively and treats punctuation literally', async () => {
    const matching = await movieFixture({ title: 'Heat. (1995)' });
    await movieFixture({ title: 'Heat X 1995' });
    await movieFixture({ title: 'Another film' });
    for (const q of ['HEAT.', '.', '(']) {
      const result = await list({ q });
      expect(result.items.map(({ movie }) => movie.id)).toEqual([matching.id]);
      expect(result.total).toBe(1);
    }
  });

  it('filters by normalized genre, year, director and actor, separately or together', async () => {
    const matching = await movieFixture({
      title: 'Heat', releaseYear: 1995, genres: ['drama', 'crime'], director: 'Michael Mann', actors: ['Al Pacino'],
    });
    await movieFixture({ title: 'Other film', releaseYear: 2010, genres: ['comedy'] });
    const filters = { genre: 'Drama', year: '1995', director: 'mann', actor: 'PACINO' };
    for (const query of [filters, ...Object.entries(filters).map(([key, value]) => ({ [key]: value }))]) {
      const result = await list(query);
      expect(result.items.map(({ movie }) => movie.id)).toEqual([matching.id]);
      expect(result.total).toBe(1);
    }
  });

  it('sorts by title without regard to case and can sort by year descending', async () => {
    const first = await movieFixture({ title: 'a film', releaseYear: 2000 });
    const second = await movieFixture({ title: 'Z Film', releaseYear: 2020 });
    const byTitle = await list({ sort: 'title', order: 'asc' });
    const byYear = await list({ sort: 'releaseYear', order: 'desc' });
    expect(byTitle.items.map(({ movie }) => movie.id)).toEqual([first.id, second.id]);
    expect(byYear.items.map(({ movie }) => movie.id)).toEqual([second.id, first.id]);
  });

  it('uses newest first and an ID tiebreak, keeping the filtered count across pages', async () => {
    const old = await movieFixture({ createdAt: new Date('2025-01-01') });
    const tied = await Promise.all([
      movieFixture({ createdAt: new Date('2026-01-01') }),
      movieFixture({ createdAt: new Date('2026-01-01') }),
    ]);
    await movieFixture({ genres: ['comedy'] });
    const expected = [...tied.map((movie) => movie.id).sort().reverse(), old.id];
    for (const page of ['1', '2', '3']) {
      const result = await list({ genre: 'drama', page, limit: '2' });
      const offset = (Number(page) - 1) * 2;
      expect(result.items.map(({ movie }) => movie.id)).toEqual(expected.slice(offset, offset + 2));
      expect(result.total).toBe(3);
    }
  });

  it('returns an empty page and the count for a very large page number', async () => {
    await movieFixture();
    await expect(list({ page: String(Number.MAX_SAFE_INTEGER), limit: '100' }))
      .resolves.toMatchObject({ items: [], total: 1 });
  });
});

describe('movie changes', () => {
  it('saves writable fields and keeps the creator immutable', async () => {
    const movie = await movieFixture();
    const owner = { id: movie.createdBy.toString(), role: 'user' } as const;
    const patch = { description: 'Changed', createdBy: new Types.ObjectId() };
    await updateMovie(owner, movie.id, patch);
    const stored = await Movie.findById(movie.id).orFail();
    expect(stored.description).toBe(patch.description);
    expect(stored.createdBy.equals(movie.createdBy)).toBe(true);
  });

  it('rejects updates that would duplicate a title and year', async () => {
    await movieFixture(input);
    const movie = await movieFixture({ releaseYear: input.releaseYear });
    const owner = { id: movie.createdBy.toString(), role: 'user' } as const;
    await expect(updateMovie(owner, movie.id, { title: 'HEAT' })).rejects.toMatchObject({ status: 409 });
    const stored = await Movie.findById(movie.id).orFail();
    expect(stored.title).toBe(movie.title);
  });

  it('deletes the movie when requested by its owner', async () => {
    const movie = await movieFixture();
    await deleteMovie({ id: movie.createdBy.toString(), role: 'user' }, movie.id);
    expect(await Movie.exists({ _id: movie._id })).toBeNull();
  });

  it('deletes just the reviews of the deleted movie', async () => {
    const movie = await movieFixture();
    const [first, second, other] = await Promise.all([
      createReview({ movie: movie._id }), createReview({ movie: movie._id }), createReview(),
    ]);
    await deleteMovie({ id: movie.createdBy.toString(), role: 'user' }, movie.id);
    expect(await Movie.exists({ _id: movie._id })).toBeNull();
    expect(await Review.countDocuments({ _id: { $in: [first._id, second._id] } })).toBe(0);
    expect(await Review.exists({ _id: other._id })).not.toBeNull();
  });

  it('blocks another user from updating or deleting the movie', async () => {
    const movie = await movieFixture();
    const { user } = await createUser();
    const actor = { id: user.id, role: 'user' } as const;
    await expect(updateMovie(actor, movie.id, { title: 'Changed' })).rejects.toMatchObject({ status: 403 });
    await expect(deleteMovie(actor, movie.id)).rejects.toMatchObject({ status: 403 });
    expect((await Movie.findById(movie.id).orFail()).title).toBe(movie.title);
  });
});
