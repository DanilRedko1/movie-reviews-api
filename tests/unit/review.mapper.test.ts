import { Types } from 'mongoose';
import { toReviewDto } from '../../src/dto/mappers';
import { reviewDtoSchema } from '../../src/schemas/review.schema';

describe('toReviewDto', () => {
  const doc = {
    _id: new Types.ObjectId(),
    movie: new Types.ObjectId(),
    author: new Types.ObjectId(),
    rating: 4,
    text: 'Tight plot',
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date('2026-01-03T03:04:05.000Z'),
    __v: 0,
  };

  it('contains exactly the DTO keys and passes the strict schema', () => {
    const dto = toReviewDto(doc, 'Ann');
    expect(Object.keys(dto).sort()).toEqual(['author', 'createdAt', 'id', 'movieId', 'rating', 'text', 'updatedAt']);
    expect(dto).toEqual({
      id: doc._id.toString(),
      movieId: doc.movie.toString(),
      author: { id: doc.author.toString(), name: 'Ann' },
      rating: 4,
      text: 'Tight plot',
      createdAt: '2026-01-02T03:04:05.000Z',
      updatedAt: '2026-01-03T03:04:05.000Z',
    });
    expect(reviewDtoSchema.safeParse(dto).success).toBe(true);
  });

  it('keeps the stored author id and names the author "Deleted user" when the user is gone', () => {
    const dto = toReviewDto(doc);
    expect(dto.author).toEqual({ id: doc.author.toString(), name: 'Deleted user' });
    expect(reviewDtoSchema.safeParse(dto).success).toBe(true);
  });
});
