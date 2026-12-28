import {
  createReviewBody, listReviewsQuery, movieIdParams, reviewDtoSchema, updateReviewBody,
} from '../../src/schemas/review.schema';

const id = '0123456789abcdef01234567';
const date = '2026-01-02T03:04:05.000Z';

describe('movieIdParams', () => {
  it('normalizes the parent movie ID', () => {
    expect(movieIdParams.parse({ movieId: id.toUpperCase() })).toEqual({ movieId: id });
    expect(movieIdParams.safeParse({ movieId: 'bad' }).success).toBe(false);
  });
});

describe('createReviewBody', () => {
  it.each([0, 6, 4.5, '4'])('rejects rating %j with the same validation message', (rating) => {
    const result = createReviewBody.safeParse({ rating, text: 'Tight plot' });
    expect(result.error?.issues[0]).toMatchObject({ path: ['rating'], message: 'Must be an integer between 1 and 5' });
  });

  it('trims the review and accepts the character limit', () => {
    expect(createReviewBody.parse({ rating: 4, text: ' Tight plot ' }).text).toBe('Tight plot');
    expect(createReviewBody.safeParse({ rating: 4, text: '😀'.repeat(2000) }).success).toBe(true);
  });

  it.each([' ', 'x'.repeat(2001)])('rejects text outside the bounds', (text) => {
    expect(createReviewBody.safeParse({ rating: 4, text }).success).toBe(false);
  });

  it.each(['author', 'movie'])('rejects unknown field %s', (field) => {
    expect(createReviewBody.safeParse({ rating: 4, text: 'Tight plot', [field]: id }).success).toBe(false);
  });
});

describe('updateReviewBody', () => {
  it.each([{ rating: 5 }, { text: 'Better on a second watch' }])('allows partial changes %j', (patch) => {
    expect(updateReviewBody.parse(patch)).toEqual(patch);
  });

  it.each([{}, { rating: 4, movie: id }, { text: 'Good', author: id }, { rating: '4' }])('rejects %j', (patch) => {
    expect(updateReviewBody.safeParse(patch).success).toBe(false);
  });
});

describe('listReviewsQuery', () => {
  it('uses bounded pagination with the documented defaults', () => {
    expect(listReviewsQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(listReviewsQuery.parse({ page: '2', limit: '100' })).toEqual({ page: 2, limit: 100 });
  });

  it.each([{ page: '0' }, { limit: '101' }, { limit: ['10'] }, { sort: 'rating' }])('rejects %j', (query) => {
    expect(listReviewsQuery.safeParse(query).success).toBe(false);
  });
});

it('requires the exact public review DTO, including the author shape', () => {
  const dto = { id, movieId: id, author: { id, name: 'Test User' }, rating: 4, text: 'Tight plot', createdAt: date, updatedAt: date };
  expect(reviewDtoSchema.parse(dto)).toEqual(dto);
  expect(reviewDtoSchema.safeParse({ ...dto, movie: id }).success).toBe(false);
  expect(reviewDtoSchema.safeParse({ ...dto, author: { ...dto.author, email: 'test@example.com' } }).success).toBe(false);
});
