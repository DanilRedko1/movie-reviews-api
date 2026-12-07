import {
  createReviewBody,
  listReviewsQuery,
  movieIdParams,
  reviewDtoSchema,
  updateReviewBody,
} from '../../src/schemas/review.schema';

const valid = { rating: 4, text: 'Tight plot' };
const id = '64b0c0ffee0000000000aaaa';

describe('movieIdParams', () => {
  it('accepts a 24-hex movieId and rejects a malformed one or extra keys', () => {
    expect(movieIdParams.safeParse({ movieId: id }).success).toBe(true);
    expect(movieIdParams.safeParse({ movieId: 'abc' }).success).toBe(false);
    expect(movieIdParams.safeParse({ movieId: id, id }).success).toBe(false);
  });
});

describe('createReviewBody', () => {
  const ok = (patch: object) => createReviewBody.safeParse({ ...valid, ...patch }).success;

  it('accepts a valid body', () => {
    expect(createReviewBody.safeParse(valid).success).toBe(true);
  });

  it('rating: 1 and 5 pass; 0, 6, 3.5 and the string "4" fail', () => {
    expect(ok({ rating: 1 })).toBe(true);
    expect(ok({ rating: 5 })).toBe(true);
    expect(ok({ rating: 0 })).toBe(false);
    expect(ok({ rating: 6 })).toBe(false);
    expect(ok({ rating: 3.5 })).toBe(false);
    expect(ok({ rating: '4' })).toBe(false);
  });

  it('rating is required', () => {
    expect(createReviewBody.safeParse({ text: 'x' }).success).toBe(false);
  });

  it('text: 1 and 2000 characters pass; empty, whitespace-only and 2001 fail', () => {
    expect(ok({ text: 'a' })).toBe(true);
    expect(ok({ text: 'a'.repeat(2000) })).toBe(true);
    expect(ok({ text: '' })).toBe(false);
    expect(ok({ text: '   ' })).toBe(false);
    expect(ok({ text: 'a'.repeat(2001) })).toBe(false);
  });

  it('text is trimmed', () => {
    expect(createReviewBody.parse({ ...valid, text: '  Tight plot  ' }).text).toBe('Tight plot');
  });

  it.each(['author', 'movie', 'movieId'])('rejects the unknown field %s', (field) => {
    expect(ok({ [field]: id })).toBe(false);
  });
});

describe('updateReviewBody', () => {
  it('rejects an empty object', () => {
    expect(updateReviewBody.safeParse({}).success).toBe(false);
  });

  it('accepts one field at a time', () => {
    expect(updateReviewBody.safeParse({ rating: 2 }).success).toBe(true);
    expect(updateReviewBody.safeParse({ text: 'Better on rewatch' }).success).toBe(true);
  });

  it('applies the same limits as create', () => {
    expect(updateReviewBody.safeParse({ rating: 6 }).success).toBe(false);
    expect(updateReviewBody.safeParse({ text: '  ' }).success).toBe(false);
  });

  it.each(['author', 'movie', 'movieId'])('rejects the unknown field %s', (field) => {
    expect(updateReviewBody.safeParse({ rating: 3, [field]: id }).success).toBe(false);
  });
});

describe('listReviewsQuery', () => {
  it('defaults page to 1 and limit to 20, coercing strings', () => {
    expect(listReviewsQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(listReviewsQuery.parse({ page: '2', limit: '5' })).toEqual({ page: 2, limit: 5 });
  });

  it('limit 100 passes and 101 fails; page 0 fails', () => {
    expect(listReviewsQuery.safeParse({ limit: '100' }).success).toBe(true);
    expect(listReviewsQuery.safeParse({ limit: '101' }).success).toBe(false);
    expect(listReviewsQuery.safeParse({ limit: '0' }).success).toBe(false);
    expect(listReviewsQuery.safeParse({ page: '0' }).success).toBe(false);
  });

  it('rejects an unknown parameter', () => {
    expect(listReviewsQuery.safeParse({ sort: 'rating' }).success).toBe(false);
  });
});

describe('reviewDtoSchema', () => {
  const dto = {
    id,
    movieId: id,
    author: { id, name: 'Ann' },
    rating: 4,
    text: 'Tight plot',
    createdAt: '2026-01-02T03:04:05.000Z',
    updatedAt: '2026-01-02T03:04:05.000Z',
  };

  it('accepts the exact DTO and rejects extra keys, top-level or in author', () => {
    expect(reviewDtoSchema.safeParse(dto).success).toBe(true);
    expect(reviewDtoSchema.safeParse({ ...dto, extra: 1 }).success).toBe(false);
    expect(reviewDtoSchema.safeParse({ ...dto, author: { ...dto.author, email: 'a@b.co' } }).success).toBe(false);
  });
});
