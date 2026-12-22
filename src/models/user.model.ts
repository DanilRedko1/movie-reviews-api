import { type HydratedDocument, model, Schema } from 'mongoose';
import { maxChars } from './validators';

export interface IUser {
  email: string;
  name: string;
  passwordHash: string;
  role: 'user' | 'admin';
  refreshTokenHashes: string[];
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, unique: true },
    name: { type: String, required: true, validate: maxChars(50) },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    refreshTokenHashes: { type: [String], select: false },
  },
  { timestamps: true },
);

export const User = model<IUser>('User', userSchema);
