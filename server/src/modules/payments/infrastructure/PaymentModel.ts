import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const paymentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    /** Set when the payment is recorded from a project. */
    projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
    /** Client receipts count toward the contract. Partner rows are money out and do not. */
    direction: { type: String, enum: ['client', 'partner'], default: 'client' },
    method: { type: String, enum: ['bank_transfer', 'card', 'check', 'cash'] },
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner' },
    partnerName: { type: String, trim: true, maxlength: 160 },
    partnerType: { type: String, enum: ['subcontractor', 'designer', 'both'] },
    /** Trade chosen at record time. Later catalog edits do not change this row. */
    trade: { type: String, trim: true, maxlength: 40 },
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
