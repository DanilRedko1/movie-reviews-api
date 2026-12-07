import bcrypt from 'bcrypt';
import { env } from '../../src/config/env';
import { Movie, type MovieDocument } from '../../src/models/movie.model';
import { Review, type ReviewDocument } from '../../src/models/review.model';
import { User, type UserDocument } from '../../src/models/user.model';
import { signAccessToken } from '../../src/services/token.service';

export const DEFAULT_PASSWORD = 'correct horse battery';

let counter = 0;

export interface UserOverrides {
  email?: string;
  name?: string;
  password?: string;
  role?: 'user' | 'admin';
}

// Writes straight to the database (no HTTP, no tokens). The email is unique per call.
export async function createUser(overrides: UserOverrides = {}): Promise<{ user: UserDocument; password: string }> {
  counter += 1;
  const password = overrides.password ?? DEFAULT_PASSWORD;
  const user = await User.create({
    email: overrides.email ?? `user${counter}-${Date.now()}@example.com`,
    name: overrides.name ?? `User ${counter}`,
    role: overrides.role ?? 'user',
    passwordHash: await bcrypt.hash(password, env.BCRYPT_ROUNDS),
  });
  return { user, password };
}

export interface MovieOverrides {
  title?: string;
  releaseYear?: number;
  genres?: string[];
  director?: string;
  actors?: string[];
  description?: string;
  // User id or document; a fresh user is created when omitted.
  createdBy?: { id: string } | string;
}

// Writes a valid movie straight to the database. The title is unique per call.
export async function createMovie(overrides: MovieOverrides = {}): Promise<MovieDocument> {
  counter += 1;
  const owner = overrides.createdBy ?? (await createUser()).user;
  return Movie.create({
    title: overrides.title ?? `Movie ${counter}-${Date.now()}`,
    releaseYear: overrides.releaseYear ?? 2000,
    genres: overrides.genres ?? ['drama'],
    director: overrides.director ?? 'Some Director',
    actors: overrides.actors ?? [],
    description: overrides.description ?? '',
    createdBy: typeof owner === 'string' ? owner : owner.id,
  });
}

export interface ReviewOverrides {
  rating?: number;
  text?: string;
  // Movie / user id or document; a fresh one is created when omitted.
  movie?: { id: string } | string;
  author?: { id: string } | string;
}

// Writes a valid review straight to the database.
export async function createReview(overrides: ReviewOverrides = {}): Promise<ReviewDocument> {
  const movie = overrides.movie ?? (await createMovie());
  const author = overrides.author ?? (await createUser()).user;
  return Review.create({
    movie: typeof movie === 'string' ? movie : movie.id,
    author: typeof author === 'string' ? author : author.id,
    rating: overrides.rating ?? 3,
    text: overrides.text ?? 'A fine film',
  });
}

// A valid access token for the user (pass a UserDocument or an id string).
export function accessTokenFor(user: { id: string } | string): string {
  return signAccessToken(typeof user === 'string' ? user : user.id);
}

// Value for the Authorization header: `Bearer <access token>`.
export function authHeaderFor(user: { id: string } | string): string {
  return `Bearer ${accessTokenFor(user)}`;
}
