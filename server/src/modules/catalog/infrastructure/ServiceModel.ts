import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { PROJECT_SUBTYPE_IDS, WORK_TYPE_IDS } from '../../../shared/workCatalog.js';
import { MATERIAL_UNITS, SERVICE_UNITS } from '../domain/units.js';

export { MATERIAL_UNITS, SERVICE_UNITS } from '../domain/units.js';
export const PRICING_MODES = ['simple', 'material'] as const;

const recipeItemSchema = new Schema(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material' },
    materialName: { type: String, required: true, trim: true },
    qtyPerUnit: { type: Number, required: true, min: 0 },
    materialUnit: { type: String, enum: MATERIAL_UNITS, trim: true, default: 'EA' },
    wastagePercent: { type: Number, default: 0, min: 0, max: 100 },
    manualCost: { type: Number, min: 0, default: 0 },
  },
  { _id: true },
);

const stageTemplateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    weight: { type: Number, required: true, min: 1, max: 100 },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false },
);

const serviceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, maxlength: 80 },
    workType: { type: String, enum: WORK_TYPE_IDS, required: true },
    projectTypes: { type: [{ type: String, enum: PROJECT_SUBTYPE_IDS }], default: [] },
    unit: { type: String, enum: SERVICE_UNITS, default: 'SF', required: true },
    pricingMode: { type: String, enum: PRICING_MODES, default: 'simple', required: true },
    description: { type: String, trim: true, maxlength: 2000 },
    costPrice: { type: Number, min: 0, default: 0 },
    sellPrice: { type: Number, min: 0, default: 0 },
    recipe: { type: [recipeItemSchema], default: [] },
    stages: { type: [stageTemplateSchema], default: [] },
    isDesign: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

serviceSchema.index({ organizationId: 1, name: 1 });
serviceSchema.index({ organizationId: 1, workType: 1, isActive: 1 });

export type ServiceDocument = InferSchemaType<typeof serviceSchema> & { _id: Types.ObjectId };

export const ServiceModel = model('Service', serviceSchema);
