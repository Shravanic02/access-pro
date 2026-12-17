import mongoose, { Schema, type Document } from 'mongoose';

export interface IPermission extends Document {
  key: string;
  name: string;
  description: string;
  category: 'users' | 'tasks' | 'analytics' | 'audit' | 'settings';
  createdAt: Date;
  updatedAt: Date;
}

const permissionSchema = new Schema<IPermission>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[a-z_]+\.[a-z_]+$/,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    category: {
      type: String,
      required: true,
      enum: ['users', 'tasks', 'analytics', 'audit', 'settings'],
    },
  },
  { timestamps: true }
);

permissionSchema.index({ category: 1 });

export const Permission =
  mongoose.models.Permission || mongoose.model<IPermission>('Permission', permissionSchema);
