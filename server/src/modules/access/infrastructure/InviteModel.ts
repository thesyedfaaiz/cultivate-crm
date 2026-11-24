import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const inviteSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    firstName: { type: String, trim: true },
    lastName: { type: String, trim: true },
    phone: { type: String, trim: true },
    roleIds: [{ type: Schema.Types.ObjectId, ref: 'Role', required: true }],
    locationIds: [{ type: Schema.Types.ObjectId, ref: 'Location' }],
    tokenHash: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'revoked', 'expired'],
      default: 'pending',
    },
    invitedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    acceptedUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

inviteSchema.index({ organizationId: 1, email: 1, status: 1 });

export type InviteDocument = InferSchemaType<typeof inviteSchema> & { _id: Types.ObjectId };

export const InviteModel = model('Invite', inviteSchema);
