export type RatingStats = { reviewCount: number; averageRating: number | null };

export const NO_RATINGS: RatingStats = { reviewCount: 0, averageRating: null };

// Stub: the Review model arrives with the reviews milestone, which replaces this body with the
// $match / $group aggregation. Movies without an entry have no reviews.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- stub, the parameter is used by the real aggregation
export async function getRatingStats(_movieIds: string[]): Promise<Map<string, RatingStats>> {
  return new Map();
}
