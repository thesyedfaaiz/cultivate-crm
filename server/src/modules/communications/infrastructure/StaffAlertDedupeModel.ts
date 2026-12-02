import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

/** One send per org + template + project + calendar day for risk/staff worker alerts. */
const staffAlertDedupeSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    templateKey: { type: String, required: true, trim: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    dayKey: { type: String, required: true, trim: true },
    sentAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

staffAlertDedupeSchema.index(
  { organizationId: 1, templateKey: 1, projectId: 1, dayKey: 1 },
  { unique: true },
);

export type StaffAlertDedupeDocument = InferSchemaType<typeof staffAlertDedupeSchema> & {
  _id: Types.ObjectId;
};

export const StaffAlertDedupeModel = model('StaffAlertDedupe', staffAlertDedupeSchema);
