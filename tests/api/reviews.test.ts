import request from 'supertest';
import { createApp } from '../../src/app';
import { Review } from '../../src/models/review.model';
import { movieDtoSchema } from '../../src/schemas/movie.schema';
import { reviewDtoSchema, reviewPageSchema } from '../../src/schemas/review.schema';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createMovie, createReview, createUser } from '../helpers/factories';

const app = createApp();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const UNKNOWN_ID = '64b0c0ffee0000000000aaaa';
const valid = { rating: 4, text: 'Tight plot' };

const snapshot = async () => JSON.stringify(await Review.find().sort({ _id: 1 }).lean());

function expectError(res: request.Response, status: number, code: string): void {
  expect(res.status).toBe(status);
  expect(res.body.error.code).toBe(code);
}

const post = (movieId: string, user: { id: string }, body: object = valid) =>
  request(app).post(`/movies/${movieId}/reviews`).set('Authorization', authHeaderFor(user)).send(body);

const movieStats = async (movieId: string) => {
  const res = await request(app).get(`/movies/${movieId}`);
  const dto = movieDtoSchema.parse(res.body);
  return { reviewCount: dto.reviewCount, averageRating: dto.averageRating };
};

describe('the spec brief: success and failure example', () => {
  it('a signed-in user reviews a movie, which then shows count 1 and average 4; a second review is a 409', async () => {
    const { user } = await createUser({ name: 'Ann' });
    const movie = await createMovie();

    const res = await post(movie.id, user);
    expect(res.status).toBe(201);
    const dto = reviewDtoSchema.parse(res.body);
    expect(dto).toMatchObject({ movieId: movie.id, author: { id: user.id, name: 'Ann' }, rating: 4, text: 'Tight plot' });
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 1, averageRating: 4 });

    const before = await snapshot();
    const again = await post(movie.id, user, { rating: 1, text: 'Changed my mind' });
    expectError(again, 409, 'CONFLICT');
    expect(again.body.error.message).toBe('You have already reviewed this movie');
    expect(await snapshot()).toBe(before);
    expect(await Review.countDocuments()).toBe(1);
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 1, averageRating: 4 });
  });

  it('two parallel posts by one user give exactly one 201, one 409 and one stored review', async () => {
    const { user } = await createUser();
    const movie = await createMovie();
    const results = await Promise.all([post(movie.id, user), post(movie.id, user)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await Review.countDocuments()).toBe(1);
  });

  it('ratings 5, 4, 4 from three users show 3 and 4.33 on the detail and in the movie list', async () => {
    const movie = await createMovie();
    for (const rating of [5, 4, 4]) {
      const { user } = await createUser();
      expect((await post(movie.id, user, { rating, text: 'ok' })).status).toBe(201);
    }
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 3, averageRating: 4.33 });
    const list = await request(app).get('/movies');
    const item = list.body.items.find((m: { id: string }) => m.id === movie.id);
    expect(item).toMatchObject({ reviewCount: 3, averageRating: 4.33 });
  });
});

describe('POST /movies/:movieId/reviews', () => {
  it('rejects an anonymous caller with 401 and stores nothing', async () => {
    const movie = await createMovie();
    expectError(await request(app).post(`/movies/${movie.id}/reviews`).send(valid), 401, 'UNAUTHENTICATED');
    expect(await Review.countDocuments()).toBe(0);
  });

  it.each([
    ['rating out of range', { rating: 6, text: 'x' }],
    ['rating not an integer', { rating: 3.5, text: 'x' }],
    ['rating as string', { rating: '4', text: 'x' }],
    ['empty text', { rating: 4, text: '   ' }],
    ['missing rating', { text: 'x' }],
  ])('rejects %s with 400 and details', async (_name, body) => {
    const { user } = await createUser();
    const movie = await createMovie();
    const res = await post(movie.id, user, body);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThan(0);
    expect(await Review.countDocuments()).toBe(0);
  });

  it.each(['author', 'movie', 'movieId'])('rejects %s in the body with 400 and stores nothing', async (field) => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const movie = await createMovie();
    expectError(await post(movie.id, user, { ...valid, [field]: other.id }), 400, 'VALIDATION_ERROR');
    expect(await Review.countDocuments()).toBe(0);
  });

  it('answers 404 for an unknown movie and 400 for a malformed movieId', async () => {
    const { user } = await createUser();
    const res = await post(UNKNOWN_ID, user);
    expectError(res, 404, 'NOT_FOUND');
    expect(res.body.error.message).toBe('Movie not found');
    expectError(await post('not-an-id', user), 400, 'VALIDATION_ERROR');
    expect(await Review.countDocuments()).toBe(0);
  });

  it('lets a user review a movie they created', async () => {
    const { user } = await createUser();
    const movie = await createMovie({ createdBy: user });
    expect((await post(movie.id, user)).status).toBe(201);
  });

  it('lets an admin review a movie', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const movie = await createMovie();
    const res = await post(movie.id, admin);
    expect(res.status).toBe(201);
    expect(res.body.author.id).toBe(admin.id);
  });

  it('always takes the author from the token', async () => {
    const [{ user: a }, { user: b }] = [await createUser(), await createUser()];
    const movie = await createMovie();
    const res = await post(movie.id, b);
    expect(res.body.author.id).toBe(b.id);
    expect(res.body.author.id).not.toBe(a.id);
  });
});

describe('GET /movies/:movieId/reviews', () => {
  it('works without a token, lists newest first and reports pagination metadata', async () => {
    const movie = await createMovie();
    for (const text of ['first', 'second', 'third']) await createReview({ movie, text });

    const res = await request(app).get(`/movies/${movie.id}/reviews`);
    expect(res.status).toBe(200);
    const page = reviewPageSchema.parse(res.body);
    expect(page.items.map((r) => r.text)).toEqual(['third', 'second', 'first']);
    expect(page).toMatchObject({ page: 1, limit: 20, total: 3 });

    const second = await request(app).get(`/movies/${movie.id}/reviews?page=2&limit=2`);
    expect(reviewPageSchema.parse(second.body)).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect(second.body.items.map((r: { text: string }) => r.text)).toEqual(['first']);
  });

  it('only lists reviews of that movie', async () => {
    const [m1, m2] = [await createMovie(), await createMovie()];
    await createReview({ movie: m1 });
    await createReview({ movie: m2 });
    const res = await request(app).get(`/movies/${m1.id}/reviews`);
    expect(res.body.total).toBe(1);
  });

  it('answers 404 for an unknown movie and 400 for a malformed id, limit 101 or an unknown parameter', async () => {
    const movie = await createMovie();
    expectError(await request(app).get(`/movies/${UNKNOWN_ID}/reviews`), 404, 'NOT_FOUND');
    expectError(await request(app).get('/movies/nope/reviews'), 400, 'VALIDATION_ERROR');
    expectError(await request(app).get(`/movies/${movie.id}/reviews?limit=101`), 400, 'VALIDATION_ERROR');
    expectError(await request(app).get(`/movies/${movie.id}/reviews?sort=rating`), 400, 'VALIDATION_ERROR');
  });
});

describe('GET /reviews/:id', () => {
  it('works without a token and returns the strict DTO', async () => {
    const review = await createReview({ rating: 5, text: 'Great' });
    const res = await request(app).get(`/reviews/${review.id}`);
    expect(res.status).toBe(200);
    expect(reviewDtoSchema.parse(res.body)).toMatchObject({ id: review.id, rating: 5, text: 'Great' });
  });

  it('renders a review whose author no longer exists with "Deleted user"', async () => {
    const { user } = await createUser();
    const review = await createReview({ author: user });
    await user.deleteOne();
    const res = await request(app).get(`/reviews/${review.id}`);
    expect(res.status).toBe(200);
    expect(reviewDtoSchema.parse(res.body).author).toEqual({ id: user.id, name: 'Deleted user' });
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    expectError(await request(app).get(`/reviews/${UNKNOWN_ID}`), 404, 'NOT_FOUND');
    expectError(await request(app).get('/reviews/nope'), 400, 'VALIDATION_ERROR');
  });
});

describe('PATCH /reviews/:id', () => {
  const patch = (id: string, user: { id: string } | null, body: object) => {
    const req = request(app).patch(`/reviews/${id}`);
    return (user ? req.set('Authorization', authHeaderFor(user)) : req).send(body);
  };

  it('lets the author change rating and text', async () => {
    const { user } = await createUser();
    const review = await createReview({ author: user, rating: 3 });
    const res = await patch(review.id, user, { rating: 5, text: 'Better on rewatch' });
    expect(res.status).toBe(200);
    expect(reviewDtoSchema.parse(res.body)).toMatchObject({ id: review.id, rating: 5, text: 'Better on rewatch' });
  });

  it('rejects an anonymous caller with 401 and leaves the review unchanged', async () => {
    const review = await createReview();
    const before = await snapshot();
    expectError(await patch(review.id, null, { rating: 1 }), 401, 'UNAUTHENTICATED');
    expect(await snapshot()).toBe(before);
  });

  it('answers 403 for another user, and for the movie owner who is not the author; the review is unchanged', async () => {
    const owner = (await createUser()).user;
    const movie = await createMovie({ createdBy: owner });
    const review = await createReview({ movie });
    const other = (await createUser()).user;
    const before = await snapshot();
    for (const caller of [other, owner]) {
      const res = await patch(review.id, caller, { rating: 1 });
      expectError(res, 403, 'FORBIDDEN');
      expect(res.body.error.message).toBe('You may only change your own reviews');
    }
    expect(await snapshot()).toBe(before);
  });

  it('lets an admin who is not the author change it', async () => {
    const review = await createReview({ rating: 3 });
    const { user: admin } = await createUser({ role: 'admin' });
    const res = await patch(review.id, admin, { rating: 2 });
    expect(res.status).toBe(200);
    expect(res.body.author.id).toBe(review.author.toString());
    expect((await Review.findById(review.id))?.rating).toBe(2);
  });

  it('shows the new exact average on the movie after a rating change', async () => {
    const movie = await createMovie();
    const { user } = await createUser();
    await createReview({ movie, rating: 5 });
    const mine = await createReview({ movie, author: user, rating: 4 });
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 2, averageRating: 4.5 });
    await patch(mine.id, user, { rating: 1 });
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 2, averageRating: 3 });
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const { user } = await createUser();
    expectError(await patch(UNKNOWN_ID, user, { rating: 1 }), 404, 'NOT_FOUND');
    expectError(await patch('nope', user, { rating: 1 }), 400, 'VALIDATION_ERROR');
  });

  it('rejects {} and unknown fields with 400 and changes nothing', async () => {
    const { user } = await createUser();
    const other = (await createUser()).user;
    const review = await createReview({ author: user });
    const before = await snapshot();
    expectError(await patch(review.id, user, {}), 400, 'VALIDATION_ERROR');
    for (const field of ['author', 'movie', 'movieId']) {
      expectError(await patch(review.id, user, { rating: 1, [field]: other.id }), 400, 'VALIDATION_ERROR');
    }
    expectError(await patch(review.id, user, { rating: 9 }), 400, 'VALIDATION_ERROR');
    expect(await snapshot()).toBe(before);
  });
});

describe('DELETE /reviews/:id', () => {
  const del = (id: string, user: { id: string } | null) => {
    const req = request(app).delete(`/reviews/${id}`);
    return user ? req.set('Authorization', authHeaderFor(user)) : req;
  };

  it('lets the author delete (204) and the count drops; a movie back at zero shows a null average', async () => {
    const { user } = await createUser();
    const movie = await createMovie();
    const review = await createReview({ movie, author: user, rating: 4 });
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 1, averageRating: 4 });
    const res = await del(review.id, user);
    expect(res.status).toBe(204);
    expect(await movieStats(movie.id)).toEqual({ reviewCount: 0, averageRating: null });
    expectError(await request(app).get(`/reviews/${review.id}`), 404, 'NOT_FOUND');
  });

  it('rejects an anonymous caller with 401 and keeps the review', async () => {
    const review = await createReview();
    expectError(await del(review.id, null), 401, 'UNAUTHENTICATED');
    expect(await Review.countDocuments()).toBe(1);
  });

  it('answers 403 for another user and for the movie owner who is not the author', async () => {
    const owner = (await createUser()).user;
    const review = await createReview({ movie: await createMovie({ createdBy: owner }) });
    const other = (await createUser()).user;
    const before = await snapshot();
    expectError(await del(review.id, other), 403, 'FORBIDDEN');
    expectError(await del(review.id, owner), 403, 'FORBIDDEN');
    expect(await snapshot()).toBe(before);
  });

  it('lets an admin who is not the author delete', async () => {
    const review = await createReview();
    const { user: admin } = await createUser({ role: 'admin' });
    expect((await del(review.id, admin)).status).toBe(204);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('answers 404 for an unknown id and 400 for a malformed one', async () => {
    const { user } = await createUser();
    expectError(await del(UNKNOWN_ID, user), 404, 'NOT_FOUND');
    expectError(await del('nope', user), 400, 'VALIDATION_ERROR');
  });
});

describe('DELETE /movies/:id cascade', () => {
  it('makes the movie reviews answer 404 and leaves another movie review in place', async () => {
    const owner = (await createUser()).user;
    const doomed = await createMovie({ createdBy: owner });
    const kept = await createMovie();
    const gone = await createReview({ movie: doomed });
    const survivor = await createReview({ movie: kept });

    const res = await request(app).delete(`/movies/${doomed.id}`).set('Authorization', authHeaderFor(owner));
    expect(res.status).toBe(204);

    expectError(await request(app).get(`/reviews/${gone.id}`), 404, 'NOT_FOUND');
    expect((await request(app).get(`/reviews/${survivor.id}`)).status).toBe(200);
    expect(await Review.countDocuments()).toBe(1);
  });
});
