import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const approvalRequestSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location' },
    limitType: {
      type: String,
      enum: ['quote.discount', 'change_order'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    requestedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestedAmountCents: { type: Number },
    requestedPercent: { type: Number },
    currency: { type: String, default: 'USD' },
    reason: { type: String, trim: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, required: true },
    decidedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    decisionNote: { type: String, trim: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

approvalRequestSchema.index({ organizationId: 1, status: 1, createdAt: -1 });

export type ApprovalRequestDocument = InferSchemaType<typeof approvalRequestSchema> & {
  _id: Types.ObjectId;
};

export const ApprovalRequestModel = model('ApprovalRequest', approvalRequestSchema);
