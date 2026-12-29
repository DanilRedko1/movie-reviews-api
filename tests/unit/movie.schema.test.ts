import { idParams } from '../../src/schemas/common.schema';
import { createMovieBody, listMoviesQuery, updateMovieBody } from '../../src/schemas/movie.schema';

const input = {
  title: 'Heat', releaseYear: 1995, genres: ['crime', 'thriller'], director: 'Michael Mann',
  actors: ['Al Pacino', 'Robert De Niro'], description: 'A detective hunts a crew of thieves.',
};
const maxYear = new Date().getFullYear() + 5;

describe('idParams', () => {
  it('accepts an ID and normalizes it', () => {
    expect(idParams.parse({ id: 'A'.repeat(24) })).toEqual({ id: 'a'.repeat(24) });
  });

  it.each([{ id: 'wrong' }, { id: 'a'.repeat(24), extra: 'ignored' }])('rejects %j', (params) => {
    expect(idParams.safeParse(params).success).toBe(false);
  });
});

describe('createMovieBody', () => {
  it('accepts a complete movie', () => {
    expect(createMovieBody.parse(input)).toEqual(input);
  });

  it('trims titles and normalizes genres without duplicates', () => {
    expect(createMovieBody.parse({ ...input, title: ' Heat ', genres: [' Crime ', 'crime', 'Thriller'] }))
      .toMatchObject({ title: 'Heat', genres: ['crime', 'thriller'] });
  });

  it.each([1888, maxYear])('accepts year %i', (releaseYear) => {
    expect(createMovieBody.parse({ ...input, releaseYear }).releaseYear).toBe(releaseYear);
  });

  it.each([
    { title: ' ' }, { title: 'x'.repeat(201) },
    { releaseYear: 1887 }, { releaseYear: maxYear + 1 }, { releaseYear: 1995.5 }, { releaseYear: '1995' },
    { genres: [] }, { genres: ['a', 'b', 'c', 'd', 'e', 'f'] }, { genres: [' '] }, { genres: ['g'.repeat(31)] },
    { director: '' }, { director: 'x'.repeat(101) },
    { actors: Array.from({ length: 31 }, () => 'actor') }, { actors: [''] }, { actors: ['x'.repeat(101)] },
    { description: 'x'.repeat(2001) }, { createdBy: 'a'.repeat(24) },
  ])('rejects invalid or unknown fields %j', (fields) => {
    expect(createMovieBody.safeParse({ ...input, ...fields }).success).toBe(false);
  });
});

describe('updateMovieBody', () => {
  it('reports an empty update', () => {
    const result = updateMovieBody.safeParse({});
    expect(result.error?.issues[0].message).toBe('At least one field is required');
  });

  it('allows a partial update without setting omitted fields', () => {
    expect(updateMovieBody.parse({ description: '' })).toEqual({ description: '' });
  });

  it.each([{ id: 'a'.repeat(24) }, { genres: [] }, { title: '' }])('rejects %j', (patch) => {
    expect(updateMovieBody.safeParse(patch).success).toBe(false);
  });
});

describe('listMoviesQuery', () => {
  it('provides the documented defaults', () => {
    expect(listMoviesQuery.parse({})).toEqual({ sort: 'createdAt', order: 'desc', page: 1, limit: 20 });
  });

  it('coerces numbers and normalizes search terms', () => {
    expect(listMoviesQuery.parse({ q: ' Heat ', genre: ' Crime ', year: '1995', page: '2', limit: '5' }))
      .toMatchObject({ q: 'Heat', genre: 'crime', year: 1995, page: 2, limit: 5 });
  });

  it.each([
    { limit: '101' }, { limit: '0' }, { page: '0' }, { page: ['1'] }, { year: ['1995'] },
    { sort: 'rating' }, { order: 'up' }, { q: 'x'.repeat(101) }, { 'q[$ne]': 'x' },
    { genre: ['crime', 'drama'] }, { limit: true },
  ])('rejects %j', (query) => {
    expect(listMoviesQuery.safeParse(query).success).toBe(false);
  });
});
