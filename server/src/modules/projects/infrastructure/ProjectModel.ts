import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const PROJECT_TYPES = [
  'landscape',
  'construction',
  'inspection',
  'maintenance',
  'other',
] as const;

export const PROJECT_STATUSES = ['active', 'on_hold', 'done'] as const;
export const STAGE_STATUSES = ['not_started', 'in_progress', 'done'] as const;
export const PUNCH_STATUSES = ['open', 'done'] as const;

const stageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: STAGE_STATUSES, default: 'not_started', required: true },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    dueDate: { type: Date },
    assignedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    notes: { type: String, trim: true, maxlength: 2000 },
    sortOrder: { type: Number, default: 0 },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

const punchItemSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    status: { type: String, enum: PUNCH_STATUSES, default: 'open', required: true },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    closedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    closedAt: { type: Date },
  },
  { timestamps: true },
);

const recurringBillingSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    startDate: { type: Date },
    months: { type: Number, min: 1 },
    amount: { type: Number, min: 0 },
    scope: { type: String, trim: true, maxlength: 2000 },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', required: true, index: true },
    quoteId: { type: Schema.Types.ObjectId, ref: 'Quote', required: true, index: true },
    projectNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    projectType: { type: String, enum: PROJECT_TYPES, default: 'landscape', required: true },
    status: { type: String, enum: PROJECT_STATUSES, default: 'active', required: true },
    /** Internal quote cost — not contract sell value. */
    budget: { type: Number, required: true, min: 0 },
    siteSupervisorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    projectManagerUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    fieldStaffUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    startDate: { type: Date },
    targetCompletionDate: { type: Date },
    completedAt: { type: Date },
    notes: { type: String, trim: true, maxlength: 4000 },
    recurringBilling: { type: recurringBillingSchema, default: () => ({ enabled: false }) },
    stages: { type: [stageSchema], default: [] },
    punchList: { type: [punchItemSchema], default: [] },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

projectSchema.index({ organizationId: 1, projectNumber: 1 }, { unique: true });
projectSchema.index({ organizationId: 1, clientId: 1, status: 1 });
projectSchema.index({ organizationId: 1, contractId: 1 }, { unique: true });

export type ProjectDocument = InferSchemaType<typeof projectSchema> & { _id: Types.ObjectId };

export const ProjectModel = model('Project', projectSchema);
