import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const vendorRateSchema = new Schema(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
    /** Branch this price belongs to. Absent only on rates saved before branch prices. */
    locationId: { type: Schema.Types.ObjectId, ref: 'Location' },
    rate: { type: Number, required: true, min: 0 },
    stock: { type: Number, min: 0, default: 0 },
    unit: { type: String, trim: true, default: 'EA' },
    rateUpdatedAt: { type: Date, required: true },
  },
  { _id: true },
);

const vendorSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    contactName: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    /** Offices this vendor supplies. A quote offers the vendor only for its assigned branch. */
    locationIds: [{ type: Schema.Types.ObjectId, ref: 'Location' }],
    categories: { type: [String], default: [] },
    /** Prospect stays available on quotes. Inactive does not. */
    status: { type: String, enum: ['active', 'prospect', 'inactive'], default: 'active' },
    freightAmount: { type: Number, min: 0, default: 0 },
    notes: { type: String, trim: true, maxlength: 2000 },
    materials: { type: [vendorRateSchema], default: [] },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

vendorSchema.index({ organizationId: 1, name: 1 });
vendorSchema.index({ organizationId: 1, locationIds: 1 });

export type VendorDocument = InferSchemaType<typeof vendorSchema> & { _id: Types.ObjectId };

export const VendorModel = model('Vendor', vendorSchema);
