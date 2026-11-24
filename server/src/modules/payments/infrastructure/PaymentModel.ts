import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const paymentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    /** Dollars, same unit as contract.currentValue. */
    amount: { type: Number, required: true, min: 0.01 },
    paidAt: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

paymentSchema.index({ organizationId: 1, clientId: 1, deletedAt: 1, paidAt: -1 });
paymentSchema.index({ organizationId: 1, contractId: 1, deletedAt: 1 });

export type PaymentDocument = InferSchemaType<typeof paymentSchema> & { _id: Types.ObjectId };

export const PaymentModel = model('Payment', paymentSchema);
