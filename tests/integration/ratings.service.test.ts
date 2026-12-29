import { Types } from 'mongoose';
import { Review } from '../../src/models/review.model';
import { getRatingStats } from '../../src/services/ratings.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie, createReview } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('getRatingStats', () => {
  it('returns an empty map for an empty request', async () => {
    await expect(getRatingStats([])).resolves.toEqual(new Map());
  });

  it('aggregates each requested movie independently and omits movies without reviews', async () => {
    const [first, second, unrated, ignored] = await Promise.all([
      createMovie(), createMovie(), createMovie(), createMovie(),
    ]);
    await Promise.all([
      createReview({ movie: first._id, rating: 4 }),
      createReview({ movie: first._id, rating: 5 }),
      createReview({ movie: first._id, rating: 4 }),
      createReview({ movie: second._id, rating: 2 }),
      createReview({ movie: ignored._id, rating: 1 }),
    ]);
    const stats = await getRatingStats([first.id, second.id, unrated.id, first.id]);
    expect(stats).toEqual(new Map([
      [first.id, { reviewCount: 3, averageRating: 4.33 }],
      [second.id, { reviewCount: 1, averageRating: 2 }],
    ]));
  });

  it('rounds the exact half up by using the integer rating sum', async () => {
    const movie = await createMovie();
    await Review.insertMany(Array.from({ length: 40 }, (_, index) => ({
      movie: movie._id,
      author: new Types.ObjectId(),
      rating: index === 0 ? 2 : 1,
      text: 'Review',
    })));
    const stats = await getRatingStats([movie.id]);
    expect(stats.get(movie.id)).toEqual({ reviewCount: 40, averageRating: 1.03 });
  });
});
