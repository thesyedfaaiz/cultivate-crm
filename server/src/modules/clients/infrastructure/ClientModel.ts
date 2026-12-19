import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { createAddressSchema } from '../../../shared/domain/geo.js';

const addressSchema = createAddressSchema();

export const CLIENT_TYPES = ['residential', 'commercial', 'hoa', 'estate'] as const;
export const CLIENT_SOURCES = ['referral', 'web', 'ad', 'walk_in', 'partner', 'other'] as const;
export const CLIENT_STATUSES = ['active', 'inactive', 'prospect'] as const;

const clientSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    locationIds: [{ type: Schema.Types.ObjectId, ref: 'Location', index: true }],
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: CLIENT_TYPES,
      default: 'residential',
      required: true,
    },
    source: {
      type: String,
      enum: CLIENT_SOURCES,
      default: 'other',
    },
    status: {
      type: String,
      enum: CLIENT_STATUSES,
      default: 'active',
      required: true,
    },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    secondaryPhone: { type: String, trim: true },
    address: { type: addressSchema, default: () => ({}) },
    billingAddress: { type: addressSchema },
    notes: { type: String, trim: true, maxlength: 4000 },
    birthday: { type: Date },
    tags: [{ type: String, trim: true }],
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

clientSchema.index({ organizationId: 1, name: 1 });
// 2dsphere skips documents without the field, so un-geocoded clients are fine.
clientSchema.index({ 'address.geo': '2dsphere' });
clientSchema.index({ organizationId: 1, email: 1 });
clientSchema.index({ organizationId: 1, locationId: 1, status: 1 });
clientSchema.index({ organizationId: 1, locationIds: 1, status: 1 });
clientSchema.index({
  organizationId: 1,
  name: 'text',
  email: 'text',
  phone: 'text',
  'address.city': 'text',
});

export type ClientDocument = InferSchemaType<typeof clientSchema> & { _id: Types.ObjectId };

export const ClientModel = model('Client', clientSchema);
