import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const channelAttemptSchema = new Schema(
  {
    channel: { type: String, enum: ['Email', 'SMS'], required: true },
    to: { type: String, required: true, trim: true },
    /** How the send was attempted: real SMTP, console log, future Twilio, etc. */
    mode: {
      type: String,
      enum: ['smtp', 'console', 'twilio', 'ghl', 'skipped'],
      required: true,
    },
    /** Outcome of that attempt. */
    status: {
      type: String,
      enum: ['sent', 'logged', 'failed', 'skipped'],
      required: true,
    },
    error: { type: String, trim: true },
  },
  { _id: false },
);

const messageLogSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    audience: {
      type: String,
      enum: ['client', 'staff'],
      default: 'client',
      index: true,
    },
    templateKey: { type: String, required: true, trim: true },
    templateName: { type: String, required: true, trim: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client' },
    clientName: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
    projectName: { type: String, trim: true },
    stageName: { type: String, trim: true },
    amount: { type: String, trim: true },
    paymentStatus: { type: String, trim: true },
    dueDate: { type: String, trim: true },
    subject: { type: String, trim: true },
    to: { type: String, required: true, trim: true },
    channels: { type: [String], default: [] },
    attempts: { type: [channelAttemptSchema], default: [] },
    /**
     * Overall outcome:
     * - delivered: at least one real channel sent
     * - logged: only console/log mode (no real delivery)
     * - partial: mix of success and failure
     * - failed: every attempt failed
     */
    outcome: {
      type: String,
      enum: ['delivered', 'logged', 'partial', 'failed', 'skipped'],
      default: 'logged',
    },
    /** Legacy summary label kept for older rows. */
    delivery: { type: String, enum: ['smtp', 'console', 'mixed', 'skipped'], default: 'console' },
    body: { type: String, required: true },
    sentAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

messageLogSchema.index({ organizationId: 1, sentAt: -1 });

export type MessageLogDocument = InferSchemaType<typeof messageLogSchema> & {
  _id: Types.ObjectId;
};

export const MessageLogModel = model('MessageLog', messageLogSchema);
