import { Types } from 'mongoose';
import { toMovieDto, toUserDto } from '../../src/dto/mappers';
import { movieDtoSchema } from '../../src/schemas/movie.schema';
import { userDtoSchema } from '../../src/schemas/user.schema';

describe('toUserDto', () => {
  const doc = {
    _id: new Types.ObjectId(),
    email: 'a@b.co',
    name: 'Ann',
    role: 'user' as const,
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date(),
    passwordHash: 'secret-hash',
    refreshTokenHashes: ['digest'],
  };

  it('contains exactly id, email, name, role and createdAt', () => {
    const dto = toUserDto(doc);
    expect(Object.keys(dto).sort()).toEqual(['createdAt', 'email', 'id', 'name', 'role']);
    expect(dto).toEqual({
      id: doc._id.toString(),
      email: 'a@b.co',
      name: 'Ann',
      role: 'user',
      createdAt: '2026-01-02T03:04:05.000Z',
    });
    expect(JSON.stringify(dto)).not.toContain('secret-hash');
  });

  it('produces a value the strict DTO schema accepts', () => {
    expect(userDtoSchema.safeParse(toUserDto(doc)).success).toBe(true);
  });
});

describe('toMovieDto', () => {
  const doc = {
    _id: new Types.ObjectId(),
    title: 'Alien',
    releaseYear: 1979,
    genres: ['horror'],
    director: 'Ridley Scott',
    actors: ['Sigourney Weaver'],
    description: 'In space',
    createdBy: new Types.ObjectId(),
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date('2026-02-03T04:05:06.000Z'),
    __v: 0,
  };

  it('contains exactly the DTO keys', () => {
    expect(Object.keys(toMovieDto(doc)).sort()).toEqual(
      [
        'actors',
        'averageRating',
        'createdAt',
        'createdBy',
        'description',
        'director',
        'genres',
        'id',
        'releaseYear',
        'reviewCount',
        'title',
        'updatedAt',
      ].sort(),
    );
  });

  it('exposes ids as strings and dates as ISO strings', () => {
    const dto = toMovieDto(doc);
    expect(dto.id).toBe(doc._id.toString());
    expect(dto.createdBy).toBe(doc.createdBy.toString());
    expect(dto.createdAt).toBe('2026-01-02T03:04:05.000Z');
    expect(dto.updatedAt).toBe('2026-02-03T04:05:06.000Z');
  });

  it('reports 0 reviews and a null average when no stats are given', () => {
    expect(toMovieDto(doc)).toMatchObject({ reviewCount: 0, averageRating: null });
  });

  it('uses the given stats', () => {
    expect(toMovieDto(doc, { reviewCount: 3, averageRating: 4.33 })).toMatchObject({
      reviewCount: 3,
      averageRating: 4.33,
    });
  });

  it('produces a value the strict DTO schema accepts', () => {
    expect(movieDtoSchema.safeParse(toMovieDto(doc)).success).toBe(true);
  });
});
