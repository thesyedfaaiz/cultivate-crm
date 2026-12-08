import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const aiRunSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    task: { type: String, required: true, trim: true, maxlength: 80 },
    model: { type: String, trim: true, maxlength: 80 },
    inputTokens: { type: Number, min: 0 },
    outputTokens: { type: Number, min: 0 },
    latencyMs: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['ok', 'error'], required: true },
    errorMessage: { type: String, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

aiRunSchema.index({ organizationId: 1, createdAt: -1 });

export type AiRunDocument = InferSchemaType<typeof aiRunSchema> & { _id: Types.ObjectId };

export const AiRunModel = model('AiRun', aiRunSchema);
