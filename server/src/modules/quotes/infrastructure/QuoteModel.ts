import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { PROJECT_SUBTYPE_IDS, WORK_TYPE_IDS } from '../../../shared/workCatalog.js';

export const QUOTE_STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'sent',
  'accepted',
  'declined',
  'expired',
] as const;

const materialSchema = new Schema(
  {
    materialId: { type: Schema.Types.ObjectId, ref: 'Material' },
    materialName: { type: String, required: true },
    qtyPerUnit: { type: Number, required: true },
    materialUnit: { type: String, default: 'EA' },
    wastagePercent: { type: Number, default: 0 },
    materialQty: { type: Number, default: 0 },
    rate: { type: Number, default: 0 },
    cost: { type: Number, default: 0 },
    rateSource: { type: String, enum: ['manual', 'vendor'] },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor' },
    vendorName: { type: String },
    rateUpdatedAt: { type: Date },
    added: { type: Boolean, default: false },
  },
  { _id: false },
);

const extraSchema = new Schema(
  {
    label: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    source: { type: String, enum: ['manual', 'freight'], default: 'manual' },
    vendorId: { type: Schema.Types.ObjectId, ref: 'Vendor' },
  },
  { _id: false },
);

const lineSchema = new Schema(
  {
    kind: { type: String, enum: ['simple', 'material', 'custom'], required: true },
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service' },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    unit: { type: String, default: 'EA' },
    quantity: { type: Number, default: 1, min: 0 },
    unitCost: { type: Number, default: 0 },
    unitSell: { type: Number, default: 0 },
    materials: { type: [materialSchema], default: [] },
    materialsCost: { type: Number, default: 0 },
    /** Rate per unit. The line total multiplies this by quantity. */
    labourCost: { type: Number, default: 0 },
    extras: { type: [extraSchema], default: [] },
    extrasTotal: { type: Number, default: 0 },
    overheadPercent: { type: Number, default: 0 },
    overheadAmount: { type: Number, default: 0 },
    lineCost: { type: Number, default: 0 },
    discountType: { type: String, enum: ['none', 'percent', 'amount'], default: 'none' },
    discountValue: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    sellBeforeDiscount: { type: Number, default: 0 },
    lineSell: { type: Number, default: 0 },
    marginAmount: { type: Number, default: 0 },
    /** Realized profit % on cost. */
    marginPercent: { type: Number, default: 0 },
    /** Margin % on sell — companion to marginPercent. */
    marginOnSellPercent: { type: Number, default: 0 },
    /** Requested target markup % (margin_percent pricing). */
    targetMarkupPercent: { type: Number },
    /** Which field drives the price: profit percent or sell. */
    marginMode: { type: String, enum: ['margin_percent', 'margin_amount', 'sell'] },
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner' },
    partnerName: { type: String, trim: true },
    /** Unit rate that replaces material or unit cost on this line. */
    partnerRate: { type: Number, min: 0 },
    /** LS and JOB are one charge. Any other unit multiplies the rate by quantity. */
    partnerUnit: { type: String, trim: true },
    /** Included work printed under the line when a subcontractor prices it. No quantity. */
    inclusions: { type: [String], default: [] },
    lowMargin: { type: Boolean, default: false },
    clientLabel: { type: String },
    clientScope: { type: String },
  },
  { _id: true },
);

const quoteSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    quoteNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    workType: { type: String, enum: WORK_TYPE_IDS, required: true },
    projectTypes: { type: [{ type: String, enum: PROJECT_SUBTYPE_IDS }], default: [] },
    status: { type: String, enum: QUOTE_STATUSES, default: 'draft', required: true },
    quoteDate: { type: Date, default: () => new Date() },
    validUntil: { type: Date },
    lines: { type: [lineSchema], default: [] },
    taxPercent: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    subtotal: { type: Number, default: 0 },
    totalDiscount: { type: Number, default: 0 },
    totalCost: { type: Number, default: 0 },
    totalMargin: { type: Number, default: 0 },
    averageMarginPercent: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    needsApproval: { type: Boolean, default: false },
    designAvailable: { type: Boolean },
    notes: { type: String, trim: true, maxlength: 4000 },
    terms: { type: String, trim: true, maxlength: 8000 },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    sentAt: { type: Date },
    acceptedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

quoteSchema.index({ organizationId: 1, quoteNumber: 1 }, { unique: true });
quoteSchema.index({ organizationId: 1, clientId: 1, status: 1 });
quoteSchema.index({ organizationId: 1, updatedAt: -1 });

export type QuoteDocument = InferSchemaType<typeof quoteSchema> & { _id: Types.ObjectId };

export const QuoteModel = model('Quote', quoteSchema);
