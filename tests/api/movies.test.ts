import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Movie } from '../../src/models/movie.model';
import { movieDtoSchema, moviePageSchema } from '../../src/schemas/movie.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createMovie, createReview, createUser } from '../helpers/factories';

const app = createApp();
const input = { title: 'Heat', releaseYear: 1995, genres: ['crime'], director: 'Michael Mann' };
const missingId = () => new Types.ObjectId().toString();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('POST /movies', () => {
  it.each(['user', 'admin'] as const)('creates a movie owned by the signed-in %s', async (role) => {
    const { user } = await createUser({ role });
    const res = await request(app).post('/movies').set('Authorization', authHeaderFor(user)).send(input);
    expect(res.status).toBe(201);
    expect(movieDtoSchema.parse(res.body)).toMatchObject({
      ...input, createdBy: user.id, actors: [], description: '', reviewCount: 0, averageRating: null,
    });
  });

  it('requires a session', async () => {
    const res = await request(app).post('/movies').send(input);
    expect(res.status).toBe(401);
    expect(await Movie.countDocuments()).toBe(0);
  });

  it.each([{ releaseYear: 1800 }, { createdBy: 'a'.repeat(24) }])('rejects invalid input %j', async (fields) => {
    const { user } = await createUser();
    const res = await request(app).post('/movies').set('Authorization', authHeaderFor(user)).send({ ...input, ...fields });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('rejects a duplicate title with different casing', async () => {
    const { user } = await createUser();
    await createMovie(input);
    const res = await request(app).post('/movies').set('Authorization', authHeaderFor(user))
      .send({ ...input, title: 'HEAT' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(await Movie.countDocuments()).toBe(1);
  });

  it('stores only one movie during concurrent duplicate submissions', async () => {
    const { user } = await createUser();
    const post = () => request(app).post('/movies').set('Authorization', authHeaderFor(user)).send(input);
    const results = await Promise.all([post(), post()]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await Movie.countDocuments()).toBe(1);
  });
});

describe('GET /movies/:id', () => {
  it('reads the public movie by either casing of its ID', async () => {
    const movie = await createMovie();
    for (const id of [movie.id, movie.id.toUpperCase()]) {
      const res = await request(app).get(`/movies/${id}`);
      expect(res.status).toBe(200);
      expect(movieDtoSchema.parse(res.body)).toMatchObject({
        id: movie.id, reviewCount: 0, averageRating: null,
      });
    }
  });

  it('returns 404 for an unknown ID', async () => {
    const res = await request(app).get(`/movies/${missingId()}`);
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Movie not found');
  });

  it.each(['bad', '%E0%A4%A'])('returns 400 for %s', async (id) => {
    const res = await request(app).get(`/movies/${id}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /movies', () => {
  it('returns the default public page with rating statistics', async () => {
    const movie = await createMovie();
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    expect(moviePageSchema.parse(res.body)).toMatchObject({
      items: [{ id: movie.id, reviewCount: 0, averageRating: null }], page: 1, limit: 20, total: 1,
    });
  });

  it.each(['limit=101', 'unknown=x', 'q%5B%24ne%5D=x', 'genre=crime&genre=drama'])(
    'rejects invalid query %s',
    async (query) => {
      const res = await request(app).get(`/movies?${query}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it.each([['q', 'heat'], ['genre', 'CRIME'], ['year', '1995'], ['director', 'mann'], ['actor', 'pacino']])(
    'filters by %s through HTTP',
    async (key, value) => {
      const movie = await createMovie({ ...input, actors: ['Al Pacino'] });
      await createMovie();
      const res = await request(app).get('/movies').query({ [key]: value });
      expect(res.status).toBe(200);
      const page = moviePageSchema.parse(res.body);
      expect(page.total).toBe(1);
      expect(page.items.map(({ id }) => id)).toEqual([movie.id]);
    },
  );
});

describe.each([['PATCH'], ['DELETE']] as const)('%s /movies/:id authorization', (method) => {
  function change(id: string, authorization?: string) {
    const res = method === 'PATCH' ? request(app).patch(`/movies/${id}`).send({ title: 'Changed' })
      : request(app).delete(`/movies/${id}`);
    return authorization ? res.set('Authorization', authorization) : res;
  }

  it.each(['owner', 'admin'] as const)('allows the %s', async (caller) => {
    const { user } = await createUser({ role: caller === 'admin' ? 'admin' : 'user' });
    const movie = await createMovie(caller === 'owner' ? { createdBy: user._id } : {});
    const res = await change(movie.id, authHeaderFor(user));
    if (method === 'PATCH') {
      expect(res.status).toBe(200);
      expect(movieDtoSchema.parse(res.body)).toMatchObject({ title: 'Changed', createdBy: movie.createdBy.toString() });
    } else {
      expect(res.status).toBe(204);
      expect((await request(app).get(`/movies/${movie.id}`)).status).toBe(404);
    }
  });

  it('rejects a different user and preserves the movie', async () => {
    const movie = await createMovie();
    const { user } = await createUser();
    const res = await change(movie.id, authHeaderFor(user));
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('You may only change your own movies');
    expect((await Movie.findById(movie.id).orFail()).title).toBe(movie.title);
  });

  it('requires a session', async () => {
    const movie = await createMovie();
    expect((await change(movie.id)).status).toBe(401);
    expect((await Movie.findById(movie.id).orFail()).title).toBe(movie.title);
  });

  it.each([[missingId(), 404], ['bad', 400]])('returns the right error for %s', async (id, status) => {
    const { user } = await createUser();
    expect((await change(id, authHeaderFor(user))).status).toBe(status);
  });
});

describe('PATCH /movies/:id validation', () => {
  it.each([{ createdBy: 'a'.repeat(24) }, { reviewCount: 2 }, { id: 'a'.repeat(24) }, {}])(
    'rejects %j and preserves the movie',
    async (fields) => {
      const { user } = await createUser();
      const movie = await createMovie({ createdBy: user._id });
      const res = await request(app).patch(`/movies/${movie.id}`).set('Authorization', authHeaderFor(user)).send(fields);
      expect(res.status).toBe(400);
      const stored = await Movie.findById(movie.id).orFail();
      expect(stored.updatedAt).toEqual(movie.updatedAt);
    },
  );

  it('returns 409 if the new title and year are already taken', async () => {
    const { user } = await createUser();
    await createMovie(input);
    const movie = await createMovie({ createdBy: user._id, releaseYear: input.releaseYear });
    const res = await request(app).patch(`/movies/${movie.id}`).set('Authorization', authHeaderFor(user))
      .send({ title: 'HEAT' });
    expect(res.status).toBe(409);
    expect((await Movie.findById(movie.id).orFail()).title).toBe(movie.title);
  });
});

describe('movie rating summaries and cascade deletion', () => {
  it('attaches per-movie rating statistics to a page, including movies with no reviews', async () => {
    const [first, second, unrated] = await Promise.all([createMovie(), createMovie(), createMovie()]);
    await Promise.all([
      createReview({ movie: first._id, rating: 4 }),
      createReview({ movie: first._id, rating: 5 }),
      createReview({ movie: second._id, rating: 2 }),
    ]);
    const res = await request(app).get('/movies');
    expect(res.status).toBe(200);
    const { items } = moviePageSchema.parse(res.body);
    expect(items).toHaveLength(3);
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: first.id, reviewCount: 2, averageRating: 4.5 }),
      expect.objectContaining({ id: second.id, reviewCount: 1, averageRating: 2 }),
      expect.objectContaining({ id: unrated.id, reviewCount: 0, averageRating: null }),
    ]));
  });

  it('includes the current rating statistics in a movie update response', async () => {
    const { user } = await createUser();
    const movie = await createMovie({ createdBy: user._id });
    await createReview({ movie: movie._id, rating: 3 });
    const res = await request(app).patch(`/movies/${movie.id}`)
      .set('Authorization', authHeaderFor(user)).send({ description: 'Revised' });
    expect(res.status).toBe(200);
    expect(movieDtoSchema.parse(res.body)).toMatchObject({ description: 'Revised', reviewCount: 1, averageRating: 3 });
  });

  it('removes reviews when an admin deletes their movie', async () => {
    const { user } = await createUser({ role: 'admin' });
    const review = await createReview();
    const moviePath = `/movies/${review.movie.toString()}`;
    const res = await request(app).delete(moviePath).set('Authorization', authHeaderFor(user));
    expect(res.status).toBe(204);
    expect((await request(app).get(`${moviePath}/reviews`)).status).toBe(404);
    expect((await request(app).get(`/reviews/${review.id}`)).status).toBe(404);
  });
});
