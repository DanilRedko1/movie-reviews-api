import { Types } from 'mongoose';
import { toReviewDto } from '../../src/dto/mappers';
import { reviewDtoSchema } from '../../src/schemas/review.schema';

describe('toReviewDto', () => {
  const review = {
    _id: new Types.ObjectId(),
    movie: new Types.ObjectId(),
    author: new Types.ObjectId(),
    rating: 4,
    text: 'Tight plot',
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date('2026-01-03T03:04:05.000Z'),
  };

  it('maps the exact public fields', () => {
    expect(reviewDtoSchema.parse(toReviewDto(review, 'Test User'))).toEqual({
      id: review._id.toString(),
      movieId: review.movie.toString(),
      author: { id: review.author.toString(), name: 'Test User' },
      rating: 4,
      text: 'Tight plot',
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
    });
  });

  it('keeps the author ID and uses a fallback name for a deleted account', () => {
    expect(toReviewDto(review).author).toEqual({ id: review.author.toString(), name: 'Deleted user' });
  });
});
