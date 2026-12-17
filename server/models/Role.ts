import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IRole extends Document {
  name: string;
  slug: string;
  description: string;
  permissions: Types.ObjectId[];
  isSystem: boolean;
  hierarchyLevel: number;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      match: /^[A-Z_]{2,32}$/,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    permissions: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Permission',
      },
    ],
    isSystem: {
      type: Boolean,
      default: false,
    },
    hierarchyLevel: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
      default: 10,
    },
  },
  { timestamps: true }
);

roleSchema.index({ hierarchyLevel: -1 });

export const Role = mongoose.models.Role || mongoose.model<IRole>('Role', roleSchema);
