import type { Types } from 'mongoose';
import type { IReview } from '../models/review.model';
import type { UserDocument } from '../models/user.model';
import type { MovieDto } from '../schemas/movie.schema';
import type { ReviewDto } from '../schemas/review.schema';
import type { UserDto } from '../schemas/user.schema';
import { NO_RATINGS, type RatingStats } from '../services/ratings.service';

// Fields are listed one by one so hashes can never leak into a response.
export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

interface MovieFields {
  _id: Types.ObjectId;
  title: string;
  releaseYear: number;
  genres: string[];
  director: string;
  actors: string[];
  description: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export function toMovieDto(movie: MovieFields, stats: RatingStats = NO_RATINGS): MovieDto {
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

export function toReviewDto(review: IReview & { _id: Types.ObjectId }, authorName = 'Deleted user'): ReviewDto {
  return {
    id: review._id.toString(),
    movieId: review.movie.toString(),
    author: { id: review.author.toString(), name: authorName },
    rating: review.rating,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}
