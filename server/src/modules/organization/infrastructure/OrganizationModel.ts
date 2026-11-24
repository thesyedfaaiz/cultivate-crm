import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { createAddressSchema } from '../../../shared/domain/geo.js';

const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    legalName: { type: String, trim: true },
    industry: { type: String, trim: true, default: 'landscaping' },
    currency: { type: String, default: 'USD', uppercase: true },
    timezone: { type: String, default: 'America/Chicago' },
    logoUrl: { type: String },
    /** Storage key for logoUrl, so a replacement can delete the previous file. */
    logoKey: { type: String },
    address: { type: createAddressSchema() },
    primaryEmail: { type: String, lowercase: true, trim: true },
    primaryPhone: { type: String, trim: true },
    website: { type: String, trim: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    settings: {
      quoteValidityDays: { type: Number, default: 30 },
      defaultPaymentTerms: { type: String, default: 'Net 30' },
      taxPercent: { type: Number, default: 8 },
      overheadPercent: { type: Number, default: 10 },
      minMarginPercent: { type: Number, default: 30 },
      defaultWastagePercent: { type: Number, default: 0 },
      rateStaleDays: { type: Number, default: 30 },
    },
  },
  { timestamps: true },
);

organizationSchema.index({ slug: 1 }, { unique: true });

export type OrganizationDocument = InferSchemaType<typeof organizationSchema> & {
  _id: Types.ObjectId;
};

export const OrganizationModel = model('Organization', organizationSchema);
