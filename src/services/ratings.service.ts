export type RatingStats = {
  reviewCount: number;
  averageRating: number | null;
};

export const NO_RATINGS: RatingStats = { reviewCount: 0, averageRating: null };
