import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { PARTNER_TRADE_IDS } from '../domain/partnerTrades.js';
import { SERVICE_UNITS } from '../domain/units.js';

export const PARTNER_ROLES = ['subcontractor', 'designer'] as const;

const partnerServiceSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
    serviceName: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0 },
    /** Copied from the service. The rate is always in this unit. */
    unit: { type: String, enum: SERVICE_UNITS },
  },
  { _id: false },
);

const partnerSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true },
    roles: { type: [{ type: String, enum: PARTNER_ROLES }], required: true },
    /** Primary trade (first of `trades`). Kept for payments and legacy rows. */
    trade: { type: String, enum: PARTNER_TRADE_IDS },
    trades: { type: [{ type: String, enum: PARTNER_TRADE_IDS }], default: [] },
    /** Display label (joined specialties). Kept for list filters and legacy rows. */
    specialty: { type: String, trim: true, maxlength: 400 },
    specialties: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
    contactName: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    locationIds: [{ type: Schema.Types.ObjectId, ref: 'Location' }],
    status: { type: String, enum: ['active', 'prospect', 'inactive'], default: 'active' },
    notes: { type: String, trim: true, maxlength: 2000 },
    services: { type: [partnerServiceSchema], default: [] },
    isActive: { type: Boolean, default: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

partnerSchema.index({ organizationId: 1, name: 1 });
partnerSchema.index({ organizationId: 1, 'services.serviceId': 1, isActive: 1 });

export type PartnerDocument = InferSchemaType<typeof partnerSchema> & { _id: Types.ObjectId };

export const PartnerModel = model('Partner', partnerSchema);
