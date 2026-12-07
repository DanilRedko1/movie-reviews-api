import type { MovieDto } from '../schemas/movie.schema';
import type { ReviewDto } from '../schemas/review.schema';
import type { UserDto } from '../schemas/user.schema';
import { NO_RATINGS, type RatingStats } from '../services/ratings.service';

interface UserLike {
  _id: { toString(): string };
  email: string;
  name: string;
  role: 'user' | 'admin';
  createdAt: Date;
}

export function toUserDto(user: UserLike): UserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

interface ReviewLike {
  _id: { toString(): string };
  movie: { toString(): string };
  author: { toString(): string };
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

// authorName is undefined when the author's user document no longer exists.
export function toReviewDto(review: ReviewLike, authorName?: string): ReviewDto {
  return {
    id: review._id.toString(),
    movieId: review.movie.toString(),
    author: { id: review.author.toString(), name: authorName ?? 'Deleted user' },
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

interface MovieLike {
  _id: { toString(): string };
  title: string;
  releaseYear: number;
  genres: string[];
  director: string;
  actors: string[];
  description: string;
  createdBy: { toString(): string };
  createdAt: Date;
  updatedAt: Date;
}

export function toMovieDto(movie: MovieLike, stats: RatingStats = NO_RATINGS): MovieDto {
  return {
    id: movie._id.toString(),
    title: movie.title,
    releaseYear: movie.releaseYear,
    genres: [...movie.genres],
    director: movie.director,
    actors: [...movie.actors],
    description: movie.description,
    createdBy: movie.createdBy.toString(),
    reviewCount: stats.reviewCount,
    averageRating: stats.averageRating,
    createdAt: movie.createdAt.toISOString(),
    updatedAt: movie.updatedAt.toISOString(),
  };
}
