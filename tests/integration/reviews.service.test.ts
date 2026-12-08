import { Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { User } from '../../src/models/user.model';
import { toReviewDto } from '../../src/dto/mappers';
import { deleteMovie } from '../../src/services/movies.service';
import { getRatingStats } from '../../src/services/ratings.service';
import {
  createReview as createReviewViaService,
  deleteReview,
  getReview,
  listReviews,
  updateReview,
} from '../../src/services/reviews.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie, createReview, createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

const UNKNOWN_ID = '64b0c0ffee0000000000aaaa';

async function rate(movieId: string, ratings: number[]): Promise<void> {
  for (const rating of ratings) await createReview({ movie: movieId, rating });
}

describe('getRatingStats', () => {
  it('gives the exact count and 2-decimal average: 5, 4, 4 -> 3 and 4.33', async () => {
    const movie = await createMovie();
    await rate(movie.id, [5, 4, 4]);
    expect((await getRatingStats([movie.id])).get(movie.id)).toEqual({ reviewCount: 3, averageRating: 4.33 });
  });

  it('gives 2 and 1.5 for ratings 1 and 2', async () => {
    const movie = await createMovie();
    await rate(movie.id, [1, 2]);
    expect((await getRatingStats([movie.id])).get(movie.id)).toEqual({ reviewCount: 2, averageRating: 1.5 });
  });

  it('rounds half up at .xx5: 40 reviews with sum 41 give 1.03', async () => {
    const movie = await createMovie();
    const ratings = [...Array<number>(39).fill(1), 2];
    await Review.insertMany(
      ratings.map((rating) => ({ movie: movie.id, author: new Types.ObjectId(), rating, text: 'x' })),
    );
    expect((await getRatingStats([movie.id])).get(movie.id)).toEqual({ reviewCount: 40, averageRating: 1.03 });
  });

  it('leaves a movie without reviews out of the map', async () => {
    const movie = await createMovie();
    expect((await getRatingStats([movie.id])).has(movie.id)).toBe(false);
  });

  it('does not mix several movies up in one call', async () => {
    const [a, b, c] = [await createMovie(), await createMovie(), await createMovie()];
    await rate(a.id, [5, 4, 4]);
    await rate(b.id, [1, 2]);
    const stats = await getRatingStats([a.id, b.id, c.id]);
    expect(stats.get(a.id)).toEqual({ reviewCount: 3, averageRating: 4.33 });
    expect(stats.get(b.id)).toEqual({ reviewCount: 2, averageRating: 1.5 });
    expect(stats.has(c.id)).toBe(false);
  });

  it('returns an empty map for an empty id list', async () => {
    expect((await getRatingStats([])).size).toBe(0);
  });
});

describe('unique (movie, author) index', () => {
  const input = { rating: 4, text: 'Tight plot' };

  it('refuses a second review of the same movie by the same user with a 409 conflict', async () => {
    const [movie, { user }] = [await createMovie(), await createUser()];
    await createReviewViaService(user.id, movie.id, input);
    await expect(createReviewViaService(user.id, movie.id, input)).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'You have already reviewed this movie',
    });
    expect(await Review.countDocuments()).toBe(1);
  });

  it('allows the same user to review another movie', async () => {
    const [m1, m2, { user }] = [await createMovie(), await createMovie(), await createUser()];
    await createReviewViaService(user.id, m1.id, input);
    await createReviewViaService(user.id, m2.id, input);
    expect(await Review.countDocuments()).toBe(2);
  });

  it('allows another user to review the same movie', async () => {
    const [movie, u1, u2] = [await createMovie(), await createUser(), await createUser()];
    await createReviewViaService(u1.user.id, movie.id, input);
    await createReviewViaService(u2.user.id, movie.id, input);
    expect(await Review.countDocuments()).toBe(2);
  });

  it('answers 404 for an unknown movie and stores nothing', async () => {
    const { user } = await createUser();
    await expect(createReviewViaService(user.id, UNKNOWN_ID, input)).rejects.toMatchObject({
      status: 404,
      message: 'Movie not found',
    });
    expect(await Review.countDocuments()).toBe(0);
  });
});

describe('listReviews and getReview', () => {
  it('lists newest first with an _id tiebreak and paginates', async () => {
    const movie = await createMovie();
    const created = [];
    for (let i = 1; i <= 3; i++) created.push(await createReview({ movie: movie.id, text: `r${i}` }));
    const page1 = await listReviews(movie.id, { page: 1, limit: 2 });
    expect(page1.items.map((i) => i.review.text)).toEqual(['r3', 'r2']);
    expect(page1).toMatchObject({ page: 1, limit: 2, total: 3 });
    const page2 = await listReviews(movie.id, { page: 2, limit: 2 });
    expect(page2.items.map((i) => i.review.text)).toEqual(['r1']);
  });

  it('404s for an unknown movie', async () => {
    await expect(listReviews(UNKNOWN_ID, { page: 1, limit: 20 })).rejects.toMatchObject({ status: 404 });
  });

  it('carries the author name, and none when the author document is gone', async () => {
    const { user } = await createUser({ name: 'Ann' });
    const review = await createReview({ author: user });
    expect((await getReview(review.id)).authorName).toBe('Ann');
    await User.deleteOne({ _id: user._id });
    expect((await getReview(review.id)).authorName).toBeUndefined();
  });

  it('getReview 404s for an unknown id', async () => {
    await expect(getReview(UNKNOWN_ID)).rejects.toMatchObject({ status: 404, message: 'Review not found' });
  });
});

describe('a review whose author was deleted', () => {
  it('still maps to a DTO with the stored id and "Deleted user"', async () => {
    const { user } = await createUser();
    const review = await createReview({ author: user });
    await User.deleteOne({ _id: user._id });
    const { review: found, authorName } = await getReview(review.id);
    expect(toReviewDto(found, authorName).author).toEqual({ id: user.id, name: 'Deleted user' });
  });
});

describe('updateReview and deleteReview', () => {
  it('lets the author change rating and text, and refuses another user with 403 and no change', async () => {
    const review = await createReview({ rating: 3 });
    const { user: other } = await createUser();
    await expect(updateReview(other, review.id, { rating: 1 })).rejects.toMatchObject({
      status: 403,
      message: 'You may only change your own reviews',
    });
    expect((await Review.findById(review.id))?.rating).toBe(3);

    const updated = await updateReview({ id: review.author.toString(), role: 'user' }, review.id, { rating: 5 });
    expect(updated.review.rating).toBe(5);
  });

  it('lets an admin delete; refuses others; the movie owner has no special right', async () => {
    const owner = (await createUser()).user;
    const movie = await createMovie({ createdBy: owner });
    const review = await createReview({ movie });
    await expect(deleteReview(owner, review.id)).rejects.toMatchObject({ status: 403 });
    expect(await Review.countDocuments()).toBe(1);
    const { user: admin } = await createUser({ role: 'admin' });
    await deleteReview(admin, review.id);
    expect(await Review.countDocuments()).toBe(0);
  });

  it('404s for an unknown id before checking ownership', async () => {
    const { user } = await createUser();
    await expect(updateReview(user, UNKNOWN_ID, { rating: 1 })).rejects.toMatchObject({ status: 404 });
    await expect(deleteReview(user, UNKNOWN_ID)).rejects.toMatchObject({ status: 404 });
  });
});

describe('deleting a movie', () => {
  it('removes exactly its reviews and leaves another movie reviews', async () => {
    const owner = (await createUser()).user;
    const [doomed, kept] = [await createMovie({ createdBy: owner }), await createMovie()];
    await rate(doomed.id, [5, 4]);
    const survivor = await createReview({ movie: kept });

    await deleteMovie(owner, doomed.id);

    expect(await Movie.findById(doomed.id)).toBeNull();
    expect(await Review.countDocuments({ movie: doomed._id })).toBe(0);
    expect((await Review.find().lean()).map((r) => r._id.toString())).toEqual([survivor.id]);
  });
});
