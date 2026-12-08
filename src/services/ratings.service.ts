import { Types } from 'mongoose';
import { Review } from '../models/review.model';

export type RatingStats = { reviewCount: number; averageRating: number | null };

export const NO_RATINGS: RatingStats = { reviewCount: 0, averageRating: null };

// Movies without reviews are absent from the map; callers fall back to NO_RATINGS.
export async function getRatingStats(movieIds: string[]): Promise<Map<string, RatingStats>> {
  if (movieIds.length === 0) return new Map();
  // aggregate() does not cast strings to ObjectId, so convert here.
  const rows = await Review.aggregate<{ _id: Types.ObjectId; reviewCount: number; ratingSum: number }>([
    { $match: { movie: { $in: movieIds.map((id) => new Types.ObjectId(id)) } } },
    { $group: { _id: '$movie', reviewCount: { $sum: 1 }, ratingSum: { $sum: '$rating' } } },
  ]);
  return new Map(
    rows.map((row) => [
      row._id.toString(),
      { reviewCount: row.reviewCount, averageRating: Math.round((row.ratingSum * 100) / row.reviewCount) / 100 },
    ]),
  );
}
