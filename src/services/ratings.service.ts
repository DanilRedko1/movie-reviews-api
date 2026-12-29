import { Types } from 'mongoose';
import { Review } from '../models/review.model';

export type RatingStats = {
  reviewCount: number;
  averageRating: number | null;
};

export const NO_RATINGS: RatingStats = { reviewCount: 0, averageRating: null };

interface RatingGroup {
  _id: Types.ObjectId;
  reviewCount: number;
  ratingSum: number;
}

export async function getRatingStats(movieIds: readonly string[]): Promise<Map<string, RatingStats>> {
  if (movieIds.length === 0) return new Map();

  const rows = await Review.aggregate<RatingGroup>([
    { $match: { movie: { $in: movieIds.map((id) => new Types.ObjectId(id)) } } },
    { $group: { _id: '$movie', reviewCount: { $sum: 1 }, ratingSum: { $sum: '$rating' } } },
  ]);
  return new Map(rows.map(({ _id, reviewCount, ratingSum }) => [
    _id.toString(),
    { reviewCount, averageRating: Math.round((ratingSum * 100) / reviewCount) / 100 },
  ]));
}
