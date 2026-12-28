import mongoose, { Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { createMovieBody } from '../../src/schemas/movie.schema';
import { createMovie, getMovie } from '../../src/services/movies.service';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { createMovie as movieFixture, createUser } from '../helpers/factories';

const input = { title: 'Heat', releaseYear: 1995, genres: ['crime'], director: 'Michael Mann' };
const missingId = () => new Types.ObjectId().toString();

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('createMovie', () => {
  it('stores the creator and normalized genres', async () => {
    const { user } = await createUser();
    const body = createMovieBody.parse({ ...input, genres: [' Crime ', 'crime', 'Thriller'] });
    const movie = await createMovie(user.id, body);
    const stored = await Movie.findById(movie.id).orFail();
    expect(stored.createdBy.equals(user._id)).toBe(true);
    expect(stored.genres).toEqual(['crime', 'thriller']);
  });

  it('enforces case-insensitive title uniqueness within a release year', async () => {
    const { user } = await createUser();
    await createMovie(user.id, input);
    await expect(createMovie(user.id, { ...input, title: 'HEAT' })).rejects.toMatchObject({
      status: 409, message: 'A movie with this title and year already exists',
    });
    await expect(createMovie(user.id, { ...input, title: 'HEAT', releaseYear: 2000 }))
      .resolves.toMatchObject({ title: 'HEAT', releaseYear: 2000 });
  });
});

describe('getMovie', () => {
  it('returns the movie and empty rating statistics', async () => {
    const movie = await movieFixture();
    const result = await getMovie(movie.id);
    expect(result.movie.id).toBe(movie.id);
    expect(result.stats).toEqual({ reviewCount: 0, averageRating: null });
  });

  it('returns not found for a missing movie', async () => {
    await expect(getMovie(missingId())).rejects.toMatchObject({ status: 404, message: 'Movie not found' });
  });
});

it('fails when saving changes to a movie deleted after it was loaded', async () => {
  const movie = await movieFixture();
  const loaded = await Movie.findById(movie.id).orFail();
  await Movie.deleteOne({ _id: movie._id });
  loaded.description = 'Updated description';
  await expect(loaded.save()).rejects.toBeInstanceOf(mongoose.Error.DocumentNotFoundError);
});
