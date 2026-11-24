import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const CONTRACT_STATUSES = ['draft', 'signed', 'active', 'closed'] as const;
export const CHANGE_ORDER_STATUSES = ['pending', 'approved', 'rejected'] as const;

const changeOrderSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    value: { type: Number, required: true },
    reason: { type: String, trim: true },
    status: {
      type: String,
      enum: CHANGE_ORDER_STATUSES,
      default: 'pending',
      required: true,
    },
    approvedAt: { type: Date },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    approvalRequestId: { type: Schema.Types.ObjectId, ref: 'ApprovalRequest' },
  },
  { timestamps: true },
);

const contractSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    quoteId: { type: Schema.Types.ObjectId, ref: 'Quote', required: true, index: true },
    contractNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    status: { type: String, enum: CONTRACT_STATUSES, default: 'draft', required: true },
    originalValue: { type: Number, required: true, min: 0 },
    currentValue: { type: Number, required: true, min: 0 },
    startDate: { type: Date },
    endDate: { type: Date },
    signedAt: { type: Date },
    contractFileName: { type: String, trim: true },
    contractFileUrl: { type: String, trim: true },
    files: {
      type: [
        new Schema(
          {
            fileId: { type: Schema.Types.ObjectId, ref: 'StoredFile', required: true },
            name: { type: String, required: true, trim: true, maxlength: 240 },
          },
          { timestamps: true },
        ),
      ],
      default: [],
    },
    notes: { type: String, trim: true, maxlength: 4000 },
    changeOrders: { type: [changeOrderSchema], default: [] },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

contractSchema.index({ organizationId: 1, contractNumber: 1 }, { unique: true });
contractSchema.index({ organizationId: 1, clientId: 1, status: 1 });
contractSchema.index({ organizationId: 1, quoteId: 1 }, { unique: true });

export type ContractDocument = InferSchemaType<typeof contractSchema> & { _id: Types.ObjectId };

export const ContractModel = model('Contract', contractSchema);
