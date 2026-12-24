import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const inviteSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    memberKind: { type: String, enum: ['staff', 'client'], default: 'staff', required: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client' },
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
inviteSchema.index({ organizationId: 1, clientId: 1, status: 1 });
inviteSchema.pre('validate', function validateClientInvite() {
  if (this.memberKind === 'client' && (!this.clientId || this.locationIds.length > 0)) {
    throw new Error('Client invite requires a client and no staff locations');
  }
  if (this.memberKind === 'staff' && this.clientId) throw new Error('Staff invite cannot link to a client');
});

export type InviteDocument = InferSchemaType<typeof inviteSchema> & { _id: Types.ObjectId };

export const InviteModel = model('Invite', inviteSchema);
