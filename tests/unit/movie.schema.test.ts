import { idParams } from '../../src/schemas/common.schema';
import { createMovieBody, listMoviesQuery, updateMovieBody } from '../../src/schemas/movie.schema';

const valid = { title: 'Alien', releaseYear: 1979, genres: ['horror'], director: 'Ridley Scott' };
const thisYear = new Date().getFullYear();

describe('idParams', () => {
  it('accepts a 24-hex id', () => {
    expect(idParams.safeParse({ id: '64b0c0ffee0000000000aaaa' }).success).toBe(true);
  });

  it.each(['abc', '64b0c0ffee0000000000aaa', '64b0c0ffee0000000000aaaag', ''])('rejects %j', (id) => {
    expect(idParams.safeParse({ id }).success).toBe(false);
  });
});

describe('createMovieBody', () => {
  const ok = (patch: object) => createMovieBody.safeParse({ ...valid, ...patch }).success;

  it('accepts the minimal valid body', () => {
    expect(createMovieBody.safeParse(valid).success).toBe(true);
  });

  it('title: 1 and 200 characters pass, 0 and 201 fail, and it is trimmed', () => {
    expect(ok({ title: 'a' })).toBe(true);
    expect(ok({ title: 'a'.repeat(200) })).toBe(true);
    expect(ok({ title: '' })).toBe(false);
    expect(ok({ title: '   ' })).toBe(false);
    expect(ok({ title: 'a'.repeat(201) })).toBe(false);
    expect(createMovieBody.parse({ ...valid, title: '  Alien  ' }).title).toBe('Alien');
  });

  it('releaseYear: 1888 and current year + 5 pass, 1887 and current year + 6 fail', () => {
    expect(ok({ releaseYear: 1888 })).toBe(true);
    expect(ok({ releaseYear: thisYear + 5 })).toBe(true);
    expect(ok({ releaseYear: 1887 })).toBe(false);
    expect(ok({ releaseYear: thisYear + 6 })).toBe(false);
    expect(ok({ releaseYear: 1999.5 })).toBe(false);
    expect(ok({ releaseYear: '1999' })).toBe(false);
  });

  it('releaseYear upper bound follows the clock at validation time, not at import time', () => {
    jest.useFakeTimers({ now: new Date('2040-06-01T00:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      expect(ok({ releaseYear: 2045 })).toBe(true);
      expect(ok({ releaseYear: 2046 })).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('genres: 1 to 5 entries of 1 to 30 characters', () => {
    expect(ok({ genres: [] })).toBe(false);
    expect(ok({ genres: ['a', 'b', 'c', 'd', 'e'] })).toBe(true);
    expect(ok({ genres: ['a', 'b', 'c', 'd', 'e', 'f'] })).toBe(false);
    expect(ok({ genres: ['a'.repeat(30)] })).toBe(true);
    expect(ok({ genres: ['a'.repeat(31)] })).toBe(false);
    expect(ok({ genres: [''] })).toBe(false);
    expect(ok({ genres: ['  '] })).toBe(false);
  });

  it('genres are normalised to trimmed, lower-case, unique', () => {
    const parsed = createMovieBody.parse({ ...valid, genres: [' Sci-Fi ', 'HORROR', 'sci-fi'] });
    expect(parsed.genres).toEqual(['sci-fi', 'horror']);
  });

  it('director: required, 1 to 100 characters', () => {
    expect(ok({ director: 'a'.repeat(100) })).toBe(true);
    expect(ok({ director: 'a'.repeat(101) })).toBe(false);
    expect(ok({ director: '' })).toBe(false);
    expect(createMovieBody.safeParse({ title: 'x', releaseYear: 2000, genres: ['a'] }).success).toBe(false);
  });

  it('actors: optional, up to 30 entries of 1 to 100 characters', () => {
    expect(ok({ actors: [] })).toBe(true);
    expect(ok({ actors: Array.from({ length: 30 }, (_, i) => `Actor ${i}`) })).toBe(true);
    expect(ok({ actors: Array.from({ length: 31 }, (_, i) => `Actor ${i}`) })).toBe(false);
    expect(ok({ actors: ['a'.repeat(100)] })).toBe(true);
    expect(ok({ actors: ['a'.repeat(101)] })).toBe(false);
    expect(ok({ actors: [''] })).toBe(false);
  });

  it('description: optional, up to 2000 characters', () => {
    expect(ok({ description: '' })).toBe(true);
    expect(ok({ description: 'a'.repeat(2000) })).toBe(true);
    expect(ok({ description: 'a'.repeat(2001) })).toBe(false);
  });

  it('rejects unknown fields such as createdBy', () => {
    expect(ok({ createdBy: '64b0c0ffee0000000000aaaa' })).toBe(false);
    expect(ok({ reviewCount: 3 })).toBe(false);
  });
});

describe('updateMovieBody', () => {
  it('rejects an empty object', () => {
    expect(updateMovieBody.safeParse({}).success).toBe(false);
  });

  it('accepts one field and applies the same rules', () => {
    expect(updateMovieBody.safeParse({ director: 'Someone' }).success).toBe(true);
    expect(updateMovieBody.safeParse({ title: '' }).success).toBe(false);
    expect(updateMovieBody.parse({ genres: ['Drama', 'drama'] }).genres).toEqual(['drama']);
  });

  it('does not fill defaults for fields that were not sent', () => {
    expect(updateMovieBody.parse({ title: 'x' })).toEqual({ title: 'x' });
  });

  it('rejects unknown fields such as createdBy', () => {
    expect(updateMovieBody.safeParse({ title: 'x', createdBy: '64b0c0ffee0000000000aaaa' }).success).toBe(false);
  });
});

describe('listMoviesQuery', () => {
  it('applies defaults', () => {
    expect(listMoviesQuery.parse({})).toEqual({ page: 1, limit: 20, sort: 'createdAt', order: 'desc' });
  });

  it('coerces numbers that arrive as strings', () => {
    expect(listMoviesQuery.parse({ page: '2', limit: '5', year: '1979' })).toMatchObject({
      page: 2,
      limit: 5,
      year: 1979,
    });
  });

  it('limit: 100 passes, 101 and 0 fail', () => {
    expect(listMoviesQuery.safeParse({ limit: '100' }).success).toBe(true);
    expect(listMoviesQuery.safeParse({ limit: '101' }).success).toBe(false);
    expect(listMoviesQuery.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('page: 0, negatives, fractions and text fail', () => {
    for (const page of ['0', '-1', '1.5', 'abc']) {
      expect(listMoviesQuery.safeParse({ page }).success).toBe(false);
    }
  });

  it('sort and order are allowlisted', () => {
    expect(listMoviesQuery.safeParse({ sort: 'title', order: 'asc' }).success).toBe(true);
    expect(listMoviesQuery.safeParse({ sort: 'releaseYear' }).success).toBe(true);
    expect(listMoviesQuery.safeParse({ sort: 'averageRating' }).success).toBe(false);
    expect(listMoviesQuery.safeParse({ order: 'up' }).success).toBe(false);
  });

  it('q is at most 100 characters', () => {
    expect(listMoviesQuery.safeParse({ q: 'a'.repeat(100) }).success).toBe(true);
    expect(listMoviesQuery.safeParse({ q: 'a'.repeat(101) }).success).toBe(false);
  });

  it('genre is lower-cased', () => {
    expect(listMoviesQuery.parse({ genre: ' Horror ' }).genre).toBe('horror');
  });

  it('rejects unknown parameters, arrays and objects', () => {
    expect(listMoviesQuery.safeParse({ foo: 'x' }).success).toBe(false);
    expect(listMoviesQuery.safeParse({ q: ['a', 'b'] }).success).toBe(false);
    expect(listMoviesQuery.safeParse({ q: { $ne: 'x' } }).success).toBe(false);
  });
});
