import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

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

const movieSchema = new Schema<IMovie>(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    releaseYear: { type: Number, required: true, min: 1888, validate: Number.isInteger },
    genres: {
      type: [{ type: String, trim: true, lowercase: true, minlength: 1, maxlength: 30 }],
      validate: { validator: (g: string[]) => g.length >= 1 && g.length <= 5, message: 'Must have 1 to 5 genres' },
    },
    director: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    actors: {
      type: [{ type: String, trim: true, minlength: 1, maxlength: 100 }],
      default: [],
      validate: { validator: (a: string[]) => a.length <= 30, message: 'Must have at most 30 actors' },
    },
    description: { type: String, default: '', maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  },
  { timestamps: true },
);

// Case-insensitive: "Alien" and "alien" in the same year are the same movie.
movieSchema.index({ title: 1, releaseYear: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export type MovieDocument = HydratedDocument<IMovie>;
export const Movie = model<IMovie>('Movie', movieSchema);
