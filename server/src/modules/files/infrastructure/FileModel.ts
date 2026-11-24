import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { FILE_PURPOSES } from '../domain/fileKinds.js';

const fileSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    key: { type: String, required: true },
    originalName: { type: String, required: true, trim: true, maxlength: 240 },
    contentType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    purpose: { type: String, enum: FILE_PURPOSES, required: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

fileSchema.index({ organizationId: 1, deletedAt: 1, createdAt: -1 });

export type StoredFileDocument = InferSchemaType<typeof fileSchema> & { _id: Types.ObjectId };

export const FileModel = model('StoredFile', fileSchema);
