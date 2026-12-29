import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import { Review } from '../../src/models/review.model';
import { User } from '../../src/models/user.model';
import { movieDtoSchema } from '../../src/schemas/movie.schema';
import { reviewDtoSchema, reviewPageSchema } from '../../src/schemas/review.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createMovie, createReview, createUser } from '../helpers/factories';

const app = createApp();
const input = { rating: 4, text: 'Tight plot' };
const missingId = () => new Types.ObjectId().toString();
const movieReviews = (movieId: string) => `/movies/${movieId}/reviews`;
const reviewUrl = (id: string) => `/reviews/${id}`;

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('POST /movies/:movieId/reviews', () => {
  it.each(['user', 'admin'] as const)('creates a review attributed to the signed-in %s', async (role) => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser({ role })]);
    const res = await request(app).post(movieReviews(movie.id.toUpperCase())).set('Authorization', authHeaderFor(user))
      .send(input);
    expect(res.status).toBe(201);
    expect(reviewDtoSchema.parse(res.body)).toMatchObject({
      ...input, movieId: movie.id, author: { id: user.id, name: user.name },
    });
  });

  it('rejects anonymous writes', async () => {
    const movie = await createMovie();
    const res = await request(app).post(movieReviews(movie.id)).send(input);
    expect(res.status).toBe(401);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('does not create a review for an unknown movie', async () => {
    const { user } = await createUser();
    const res = await request(app).post(movieReviews(missingId())).set('Authorization', authHeaderFor(user)).send(input);
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Movie not found');
    expect(await Review.countDocuments()).toBe(0);
  });

  it('rejects rating outside the scale with a rating-specific detail', async () => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const res = await request(app).post(movieReviews(movie.id)).set('Authorization', authHeaderFor(user))
      .send({ ...input, rating: 9 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toEqual({ path: 'rating', message: 'Must be an integer between 1 and 5' });
    expect(await Review.countDocuments()).toBe(0);
  });

  it.each(['author', 'movie'])('rejects a client-supplied %s', async (field) => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const res = await request(app).post(movieReviews(movie.id)).set('Authorization', authHeaderFor(user))
      .send({ ...input, [field]: missingId() });
    expect(res.status).toBe(400);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('saves Unicode text at the maximum allowed character count', async () => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const text = '😀'.repeat(2000);
    const res = await request(app).post(movieReviews(movie.id)).set('Authorization', authHeaderFor(user))
      .send({ ...input, text });
    expect(res.status).toBe(201);
    expect(reviewDtoSchema.parse(res.body).text).toBe(text);
  });

  it('returns 409 for a second review by the same author', async () => {
    const review = await createReview();
    const user = await User.findById(review.author).orFail();
    const res = await request(app).post(movieReviews(review.movie.toString()))
      .set('Authorization', authHeaderFor(user)).send(input);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('You have already reviewed this movie');
    expect(await Review.countDocuments()).toBe(1);
  });

  it('returns one 201 and one 409 for concurrent duplicates', async () => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const post = () => request(app).post(movieReviews(movie.id)).set('Authorization', authHeaderFor(user)).send(input);
    const results = await Promise.all([post(), post()]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await Review.countDocuments()).toBe(1);
  });
});

describe('GET /movies/:movieId/reviews', () => {
  it('returns paginated review DTOs with author names and the unpaged count', async () => {
    const movie = await createMovie();
    const older = await createReview({ movie: movie._id, createdAt: new Date('2025-01-01') });
    const newer = await createReview({ movie: movie._id, createdAt: new Date('2026-01-01') });
    await User.deleteOne({ _id: older.author });
    const first = await request(app).get(movieReviews(movie.id)).query({ limit: 1 });
    const second = await request(app).get(movieReviews(movie.id)).query({ page: 2, limit: 1 });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(reviewPageSchema.parse(first.body)).toMatchObject({
      page: 1, limit: 1, total: 2, items: [{ id: newer.id, author: { name: 'Test User' } }],
    });
    expect(reviewPageSchema.parse(second.body)).toMatchObject({
      page: 2, limit: 1, total: 2, items: [{ id: older.id, author: { name: 'Deleted user' } }],
    });
  });

  it.each([[missingId(), 404], ['bad', 400]])('returns the correct error for %s', async (id, status) => {
    expect((await request(app).get(movieReviews(id))).status).toBe(status);
  });

  it('rejects an invalid page size', async () => {
    const movie = await createMovie();
    expect((await request(app).get(movieReviews(movie.id)).query({ limit: 101 })).status).toBe(400);
  });
});

describe('GET /reviews/:id', () => {
  it('reads a review as an anonymous caller', async () => {
    const review = await createReview();
    const res = await request(app).get(reviewUrl(review.id.toUpperCase()));
    expect(res.status).toBe(200);
    expect(reviewDtoSchema.parse(res.body)).toMatchObject({
      id: review.id, movieId: review.movie.toString(), author: { id: review.author.toString(), name: 'Test User' },
    });
  });

  it.each([[missingId(), 404], ['bad', 400]])('returns the correct error for %s', async (id, status) => {
    expect((await request(app).get(reviewUrl(id))).status).toBe(status);
  });
});

describe.each([['PATCH'], ['DELETE']] as const)('%s /reviews/:id authorization', (method) => {
  function change(id: string, authorization?: string) {
    const res = method === 'PATCH' ? request(app).patch(reviewUrl(id)).send({ rating: 5, text: 'Even better' })
      : request(app).delete(reviewUrl(id));
    return authorization ? res.set('Authorization', authorization) : res;
  }

  it.each(['author', 'admin'] as const)('allows the %s to modify the review', async (caller) => {
    const { user } = await createUser({ role: caller === 'admin' ? 'admin' : 'user' });
    const review = await createReview(caller === 'author' ? { author: user._id } : {});
    const res = await change(review.id, authHeaderFor(user));
    if (method === 'PATCH') {
      expect(res.status).toBe(200);
      expect(reviewDtoSchema.parse(res.body)).toMatchObject({
        id: review.id,
        movieId: review.movie.toString(),
        author: { id: review.author.toString() },
        rating: 5,
        text: 'Even better',
        createdAt: review.createdAt.toISOString(),
      });
    } else {
      expect(res.status).toBe(204);
      expect(await Review.exists({ _id: review._id })).toBeNull();
      expect((await request(app).get(reviewUrl(review.id))).status).toBe(404);
    }
  });

  it('rejects a different signed-in user and preserves the review', async () => {
    const [{ user }, review] = await Promise.all([createUser(), createReview()]);
    const res = await change(review.id, authHeaderFor(user));
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe('You may only change your own reviews');
    expect(await Review.findById(review.id).orFail()).toMatchObject({ rating: review.rating, text: review.text });
  });

  it('requires a session', async () => {
    const review = await createReview();
    expect((await change(review.id)).status).toBe(401);
    expect(await Review.findById(review.id).orFail()).toMatchObject({ rating: review.rating, text: review.text });
  });

  it.each([[missingId(), 404], ['bad', 400]])('returns the right error for %s', async (id, status) => {
    const { user } = await createUser();
    expect((await change(id, authHeaderFor(user))).status).toBe(status);
  });
});

describe('PATCH /reviews/:id validation', () => {
  it.each([{ author: missingId() }, { movie: missingId() }, {}])('rejects %j and leaves the review unchanged', async (patch) => {
    const { user } = await createUser();
    const review = await createReview({ author: user._id });
    const res = await request(app).patch(reviewUrl(review.id)).set('Authorization', authHeaderFor(user)).send(patch);
    expect(res.status).toBe(400);
    expect((await Review.findById(review.id).orFail()).updatedAt).toEqual(review.updatedAt);
  });
});

describe('spec brief: rating a movie', () => {
  it('updates the movie summary and rejects a duplicate without changing it', async () => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const post = (rating: number) => request(app).post(movieReviews(movie.id))
      .set('Authorization', authHeaderFor(user)).send({ ...input, rating });
    const expectStats = async (reviewCount: number, averageRating: number | null) => {
      const res = await request(app).get(`/movies/${movie.id}`);
      expect(res.status).toBe(200);
      expect(movieDtoSchema.parse(res.body)).toMatchObject({ reviewCount, averageRating });
    };

    const created = await post(4);
    expect(created.status).toBe(201);
    const review = reviewDtoSchema.parse(created.body);
    await expectStats(1, 4);
    expect((await post(1)).status).toBe(409);
    expect(await Review.countDocuments({ movie: movie._id })).toBe(1);
    await expectStats(1, 4);

    const updated = await request(app).patch(reviewUrl(review.id)).set('Authorization', authHeaderFor(user))
      .send({ rating: 5 });
    expect(updated.status).toBe(200);
    await expectStats(1, 5);
    expect((await request(app).delete(reviewUrl(review.id)).set('Authorization', authHeaderFor(user))).status).toBe(204);
    await expectStats(0, null);
  });

  it('rejects an anonymous rating and leaves the movie unreviewed', async () => {
    const movie = await createMovie();
    expect((await request(app).post(movieReviews(movie.id)).send(input)).status).toBe(401);
    expect(await Review.countDocuments({ movie: movie._id })).toBe(0);
  });
});
