import { Types } from 'mongoose';
import { Review } from '../../src/models/review.model';
import { User } from '../../src/models/user.model';
import { createReview, deleteReview, getReview, listReviews, updateReview } from '../../src/services/reviews.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie, createReview as reviewFixture, createUser } from '../helpers/factories';

const input = { rating: 4, text: 'Tight plot' };
const missingId = () => new Types.ObjectId().toString();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('createReview', () => {
  it('enforces one review per author and movie', async () => {
    const [movie, anotherMovie] = await Promise.all([createMovie(), createMovie()]);
    const [{ user }, { user: other }] = await Promise.all([createUser(), createUser()]);
    await createReview(user.id, movie.id, input);
    await expect(createReview(user.id, movie.id, input)).rejects.toMatchObject({
      status: 409, message: 'You have already reviewed this movie',
    });
    await createReview(user.id, anotherMovie.id, input);
    await createReview(other.id, movie.id, input);
    expect(await Review.countDocuments()).toBe(3);
  });

  it('stores one document during concurrent submissions', async () => {
    const [movie, { user }] = await Promise.all([createMovie(), createUser()]);
    const outcomes = await Promise.allSettled([
      createReview(user.id, movie.id, input), createReview(user.id, movie.id, input),
    ]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(outcomes.find(({ status }) => status === 'rejected')).toMatchObject({ reason: { status: 409 } });
    expect(await Review.countDocuments({ movie: movie._id })).toBe(1);
  });
});

describe('listReviews', () => {
  it('lists only the requested movie reviews, newest first with stable pages', async () => {
    const movie = await createMovie();
    const older = await reviewFixture({ movie: movie._id, createdAt: new Date('2025-01-01') });
    const tied = await Promise.all([
      reviewFixture({ movie: movie._id, createdAt: new Date('2026-01-01') }),
      reviewFixture({ movie: movie._id, createdAt: new Date('2026-01-01') }),
    ]);
    await reviewFixture();
    const first = await listReviews(movie.id, { page: 1, limit: 2 });
    const second = await listReviews(movie.id, { page: 2, limit: 2 });
    expect(first.items.map(({ review }) => review.id)).toEqual(tied.map(({ id }) => id).sort().reverse());
    expect(second.items.map(({ review }) => review.id)).toEqual([older.id]);
    expect(first.total).toBe(3);
    expect(second.total).toBe(3);
  });

  it('handles large page numbers without an unsafe database offset', async () => {
    const review = await reviewFixture();
    await expect(listReviews(review.movie.toString(), { page: Number.MAX_SAFE_INTEGER, limit: 100 }))
      .resolves.toMatchObject({ items: [], total: 1 });
  });

  it('returns not found for a missing parent movie', async () => {
    await expect(listReviews(missingId(), { page: 1, limit: 20 })).rejects.toMatchObject({
      status: 404, message: 'Movie not found',
    });
  });
});

describe('getReview', () => {
  it('returns not found for a missing review', async () => {
    await expect(getReview(missingId())).rejects.toMatchObject({ status: 404, message: 'Review not found' });
  });

  it('retains the review when the author account disappears', async () => {
    const review = await reviewFixture();
    await User.deleteOne({ _id: review.author });
    expect(await getReview(review.id)).toMatchObject({ review: { author: review.author }, authorName: undefined });
  });
});

describe('review changes', () => {
  it('updates and deletes a review for its author', async () => {
    const review = await reviewFixture();
    const actor = { id: review.author.toString(), role: 'user' } as const;
    const result = await updateReview(actor, review.id, { rating: 5 });
    expect(result.review.rating).toBe(5);
    expect(result.review.text).toBe(review.text);
    await deleteReview(actor, review.id);
    expect(await Review.exists({ _id: review._id })).toBeNull();
  });

  it('keeps the author and parent movie immutable', async () => {
    const review = await reviewFixture();
    const actor = { id: review.author.toString(), role: 'user' } as const;
    const patch = { text: 'Updated', author: new Types.ObjectId(), movie: new Types.ObjectId() };
    await updateReview(actor, review.id, patch);
    const stored = await Review.findById(review.id).orFail();
    expect(stored.text).toBe('Updated');
    expect(stored.author.equals(review.author)).toBe(true);
    expect(stored.movie.equals(review.movie)).toBe(true);
  });

  it('does not change the review when another user attempts to modify it', async () => {
    const review = await reviewFixture();
    const { user } = await createUser();
    const actor = { id: user.id, role: 'user' } as const;
    await expect(updateReview(actor, review.id, { rating: 5 })).rejects.toMatchObject({ status: 403 });
    await expect(deleteReview(actor, review.id)).rejects.toMatchObject({ status: 403 });
    expect((await Review.findById(review.id).orFail()).rating).toBe(review.rating);
  });
});
