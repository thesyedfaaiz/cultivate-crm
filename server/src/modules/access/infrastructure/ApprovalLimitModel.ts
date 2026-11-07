import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const approvalLimitSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    limitType: {
      type: String,
      enum: ['quote.discount', 'change_order'],
      required: true,
    },
    maxAmountCents: { type: Number, min: 0 },
    maxPercent: { type: Number, min: 0, max: 100 },
    currency: { type: String, default: 'USD', uppercase: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

approvalLimitSchema.index({ organizationId: 1, roleId: 1, limitType: 1 }, { unique: true });

export type ApprovalLimitDocument = InferSchemaType<typeof approvalLimitSchema> & {
  _id: Types.ObjectId;
};

export const ApprovalLimitModel = model('ApprovalLimit', approvalLimitSchema);
