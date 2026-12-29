import { Types } from 'mongoose';
import { toMovieDto, toUserDto } from '../../src/dto/mappers';
import { User } from '../../src/models/user.model';
import { movieDtoSchema } from '../../src/schemas/movie.schema';

describe('toUserDto', () => {
  const user = new User({
    email: 'ann@example.com',
    name: 'Ann',
    passwordHash: 'secret-hash',
    refreshTokenHashes: ['digest'],
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
  });

  it('maps exactly the public fields, dropping password and token data', () => {
    expect(toUserDto(user)).toStrictEqual({
      id: user._id.toString(),
      email: 'ann@example.com',
      name: 'Ann',
      role: 'user',
      createdAt: '2026-01-02T03:04:05.000Z',
    });
  });
});

describe('toMovieDto', () => {
  const movie = {
    _id: new Types.ObjectId(),
    title: 'Heat',
    releaseYear: 1995,
    genres: ['crime', 'thriller'],
    director: 'Michael Mann',
    actors: ['Al Pacino', 'Robert De Niro'],
    description: 'A detective hunts a crew of thieves.',
    createdBy: new Types.ObjectId(),
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
    updatedAt: new Date('2026-01-03T03:04:05.000Z'),
  };

  it('maps the exact DTO shape with empty rating statistics', () => {
    const dto = toMovieDto(movie);
    expect(movieDtoSchema.parse(dto)).toStrictEqual({
      id: movie._id.toString(),
      title: movie.title,
      releaseYear: movie.releaseYear,
      genres: movie.genres,
      director: movie.director,
      actors: movie.actors,
      description: movie.description,
      createdBy: movie.createdBy.toString(),
      reviewCount: 0,
      averageRating: null,
      createdAt: movie.createdAt.toISOString(),
      updatedAt: movie.updatedAt.toISOString(),
    });
    expect(dto.genres).not.toBe(movie.genres);
    expect(dto.actors).not.toBe(movie.actors);
  });

  it('includes the supplied rating statistics', () => {
    expect(toMovieDto(movie, { reviewCount: 3, averageRating: 4.33 }))
      .toMatchObject({ reviewCount: 3, averageRating: 4.33 });
  });
});
