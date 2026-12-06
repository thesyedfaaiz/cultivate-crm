import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { MATERIAL_UNITS } from '../domain/units.js';

const materialSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, maxlength: 80 },
    defaultUnit: { type: String, enum: MATERIAL_UNITS, default: 'EA', required: true },
    manualCost: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

materialSchema.index({ organizationId: 1, name: 1 });

export type MaterialDocument = InferSchemaType<typeof materialSchema> & { _id: Types.ObjectId };

export const MaterialModel = model('Material', materialSchema);
