import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const messageTemplateSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    key: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    when: { type: String, required: true, trim: true },
    audience: {
      type: String,
      enum: ['client', 'staff'],
      default: 'client',
      required: true,
      index: true,
    },
    sms: { type: Boolean, default: true },
    email: { type: Boolean, default: true },
    enabled: { type: Boolean, default: true },
    body: { type: String, required: true, maxlength: 2000 },
  },
  { timestamps: true },
);

messageTemplateSchema.index({ organizationId: 1, key: 1 }, { unique: true });

export type MessageTemplateDocument = InferSchemaType<typeof messageTemplateSchema> & {
  _id: Types.ObjectId;
};

export const MessageTemplateModel = model('MessageTemplate', messageTemplateSchema);
