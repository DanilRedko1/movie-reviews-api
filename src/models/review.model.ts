import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

export interface IReview {
  movie: Types.ObjectId;
  author: Types.ObjectId;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true, immutable: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: true },
);

// One review per user per movie; the prefix also serves "reviews of a movie".
reviewSchema.index({ movie: 1, author: 1 }, { unique: true });

export type ReviewDocument = HydratedDocument<IReview>;
export const Review = model<IReview>('Review', reviewSchema);
