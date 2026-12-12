import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES } from '../config/constants.js';

const BCRYPT_ROUNDS = 10; // ~70 ms per hash: slow enough to resist brute force, fast enough for logins

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true, // unique index; duplicates raise error 11000 → 409
      lowercase: true,
      trim: true,
    },
    // Only the bcrypt hash is stored, never the password. select:false keeps it out
    // of every query unless a query explicitly asks for it (only login does).
    passwordHash: { type: String, required: true, select: false },
    tokenVersion: { type: Number, default: 0 },
    // "Forgot password": only a SHA-256 hash of the emailed token is stored, so a leaked
    // database can't be used to reset passwords. Single use, short expiry.
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    role: { type: String, enum: ROLES, default: 'staff' },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash; // belt and braces: never serialise the hash
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.statics.hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);

userSchema.methods.checkPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

export default mongoose.model('User', userSchema);
