import { type HydratedDocument, model, Schema, type Types } from 'mongoose';
import { maxChars } from './validators';

export interface IReview {
  movie: Types.ObjectId;
  author: Types.ObjectId;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewDocument = HydratedDocument<IReview>;

const reviewSchema = new Schema<IReview>(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true, immutable: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    text: { type: String, required: true, trim: true, validate: maxChars(2000) },
  },
  { timestamps: true },
);

reviewSchema.index({ movie: 1, author: 1 }, { unique: true });

export const Review = model<IReview>('Review', reviewSchema);
