import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { type IMovie, Movie } from '../../src/models/movie.model';
import { type IReview, Review } from '../../src/models/review.model';
import { type IUser, User, type UserDocument } from '../../src/models/user.model';
import { signAccessToken } from '../../src/services/token.service';

export const DEFAULT_PASSWORD = 'correct horse battery';

export async function createUser(overrides: Partial<IUser> & { password?: string } = {}) {
  const { password = DEFAULT_PASSWORD, ...fields } = overrides;
  const user = await User.create({
    email: `user-${randomUUID()}@example.com`,
    name: 'Test User',
    passwordHash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
    ...fields,
  });
  return { user, password };
}

export const accessTokenFor = (user: UserDocument) => signAccessToken(user._id.toString());
export const authHeaderFor = (user: UserDocument) => `Bearer ${accessTokenFor(user)}`;

export async function createMovie(overrides: Partial<IMovie> = {}) {
  const createdBy = overrides.createdBy ?? (await createUser()).user._id;
  return Movie.create({
    title: `Movie ${randomUUID()}`,
    releaseYear: 2000,
    genres: ['drama'],
    director: 'Test Director',
    ...overrides,
    createdBy,
  });
}

export async function createReview(overrides: Partial<IReview> = {}) {
  const movie = overrides.movie ?? (await createMovie())._id;
  const author = overrides.author ?? (await createUser()).user._id;
  return Review.create({ rating: 4, text: 'Tight plot', ...overrides, movie, author });
}
