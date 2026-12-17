import mongoose, { Schema, type Document, type Types } from 'mongoose';

export type UserStatus = 'active' | 'suspended' | 'pending';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: Types.ObjectId;
  status: UserStatus;
  department: string;
  jobTitle: string;
  phone: string;
  bio: string;
  managerId: Types.ObjectId | null;
  lastLoginAt: Date | null;
  lastLoginIp: string;
  failedLoginAttempts: number;
  lockUntil: Date | null;
  passwordResetTokenHash: string | null;
  passwordResetExpiresAt: Date | null;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 160,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: Schema.Types.ObjectId,
      ref: 'Role',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'pending'],
      default: 'active',
    },
    department: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'General Operations',
    },
    jobTitle: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Team Member',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    managerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastLoginIp: {
      type: String,
      default: '',
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, status: 1 });
userSchema.index({ managerId: 1 });
userSchema.index({ createdAt: -1 });

export const User = mongoose.models.User || mongoose.model<IUser>('User', userSchema);
