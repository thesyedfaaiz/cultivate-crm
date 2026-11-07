import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const divisionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

divisionSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export type DivisionDocument = InferSchemaType<typeof divisionSchema> & { _id: Types.ObjectId };

export const DivisionModel = model('Division', divisionSchema);
