import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { createAddressSchema } from '../../../shared/domain/geo.js';

const addressSchema = createAddressSchema();

const locationSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true },
    address: { type: addressSchema, default: () => ({}) },
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    timezone: { type: String },
    isPrimary: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

locationSchema.index({ organizationId: 1, name: 1 }, { unique: true });
locationSchema.index({ 'address.geo': '2dsphere' });
locationSchema.index({ organizationId: 1, code: 1 }, { unique: true, sparse: true });

export type LocationDocument = InferSchemaType<typeof locationSchema> & { _id: Types.ObjectId };

export const LocationModel = model('Location', locationSchema);
