import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

/**
 * Money paid to a supplier. Separate from client receipts and partner payouts:
 * no client, contract, or project. The vendor name and office name are copied
 * onto the row so a later rename does not rewrite history.
 */
const vendorPaymentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    vendorName: { type: String, required: true, trim: true, maxlength: 160 },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    locationName: { type: String, required: true, trim: true, maxlength: 160 },
    amount: { type: Number, required: true, min: 0.01 },
    paidAt: { type: Date, required: true },
    method: { type: String, enum: ['bank_transfer', 'card', 'check', 'cash'], required: true },
    /** What the bill was for. Not a catalog material and not a project service. */
    description: { type: String, required: true, trim: true, maxlength: 160 },
    billNumber: { type: String, trim: true, maxlength: 80 },
    note: { type: String, trim: true, maxlength: 500 },
    recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

vendorPaymentSchema.index({ organizationId: 1, vendorId: 1, deletedAt: 1, paidAt: -1 });

export type VendorPaymentDocument = InferSchemaType<typeof vendorPaymentSchema> & { _id: Types.ObjectId };

export const VendorPaymentModel = model('VendorPayment', vendorPaymentSchema);
