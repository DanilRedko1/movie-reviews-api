import { type HydratedDocument, model, Schema, type Types } from 'mongoose';
import { MAX_RELEASE_YEAR } from '../schemas/movie.schema';
import { maxChars } from './validators';

export interface IMovie {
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

export type MovieDocument = HydratedDocument<IMovie>;
export const MOVIE_COLLATION = { locale: 'en', strength: 2 } as const;

const personName = { type: String, required: true, trim: true, validate: maxChars(100) };

const movieSchema = new Schema<IMovie>(
  {
    title: { type: String, required: true, trim: true, validate: maxChars(200) },
    releaseYear: { type: Number, required: true, min: 1888, max: MAX_RELEASE_YEAR, validate: Number.isInteger },
    genres: {
      type: [{ type: String, required: true, trim: true, lowercase: true, validate: maxChars(30) }],
      required: true,
      validate: {
        validator: (list: string[]) => list.length >= 1 && list.length <= 5 && new Set(list).size === list.length,
        message: 'Must contain 1 to 5 distinct genres',
      },
    },
    director: personName,
    actors: {
      type: [personName],
      default: [],
      validate: { validator: (list: string[]) => list.length <= 30, message: 'Must contain at most 30 actors' },
    },
    description: { type: String, default: '', validate: maxChars(2000) },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  },
  { timestamps: true },
);

movieSchema.index({ title: 1, releaseYear: 1 }, { unique: true, collation: MOVIE_COLLATION });

export const Movie = model<IMovie>('Movie', movieSchema);
