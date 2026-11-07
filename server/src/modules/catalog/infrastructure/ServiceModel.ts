import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const SERVICE_CATEGORIES = ['landscape', 'hardscape', 'pool', 'construction', 'inspection', 'other'] as const;
export const SERVICE_UNITS = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB'] as const;
export const PRICING_MODES = ['simple', 'material', 'stage'] as const;

const recipeItemSchema = new Schema(
  {
    materialName: { type: String, required: true, trim: true },
    qtyPerUnit: { type: Number, required: true, min: 0 },
    materialUnit: { type: String, trim: true, default: 'EA' },
    wastagePercent: { type: Number, default: 0, min: 0, max: 100 },
    manualCost: { type: Number, min: 0, default: 0 },
  },
  { _id: true },
);

const serviceSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: SERVICE_CATEGORIES, default: 'landscape', required: true },
    unit: { type: String, enum: SERVICE_UNITS, default: 'SF', required: true },
    pricingMode: { type: String, enum: PRICING_MODES, default: 'simple', required: true },
    description: { type: String, trim: true, maxlength: 2000 },
    costPrice: { type: Number, min: 0, default: 0 },
    sellPrice: { type: Number, min: 0, default: 0 },
    recipe: { type: [recipeItemSchema], default: [] },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

serviceSchema.index({ organizationId: 1, name: 1 });
serviceSchema.index({ organizationId: 1, category: 1, isActive: 1 });

export type ServiceDocument = InferSchemaType<typeof serviceSchema> & { _id: Types.ObjectId };

export const ServiceModel = model('Service', serviceSchema);
