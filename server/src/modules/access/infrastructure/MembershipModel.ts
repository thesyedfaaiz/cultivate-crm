import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const membershipSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['invited', 'active', 'disabled'],
      default: 'active',
      required: true,
    },
    roleIds: [{ type: Schema.Types.ObjectId, ref: 'Role', required: true }],
    locationIds: [{ type: Schema.Types.ObjectId, ref: 'Location' }],
    isOwner: { type: Boolean, default: false },
    title: { type: String, trim: true },
    invitedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    invitedAt: { type: Date },
    joinedAt: { type: Date },
    disabledAt: { type: Date },
    disabledReason: { type: String },
  },
  { timestamps: true },
);

membershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, status: 1 });

export type MembershipDocument = InferSchemaType<typeof membershipSchema> & {
  _id: Types.ObjectId;
};

export const MembershipModel = model('Membership', membershipSchema);
