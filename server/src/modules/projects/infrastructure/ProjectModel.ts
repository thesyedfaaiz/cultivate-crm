import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { PROJECT_SUBTYPE_IDS, WORK_TYPE_IDS } from '../../../shared/workCatalog.js';

export const PROJECT_STATUSES = ['active', 'on_hold', 'done'] as const;
export const STAGE_STATUSES = ['not_started', 'in_progress', 'review', 'done'] as const;
export const PUNCH_STATUSES = ['open', 'done'] as const;
export const SCHEDULE_STATUSES = ['on_track', 'at_risk', 'delayed'] as const;

const serviceStageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    weight: { type: Number, required: true, min: 1, max: 100 },
    status: { type: String, enum: STAGE_STATUSES, default: 'not_started', required: true },
    dueDate: { type: Date },
    /** Baseline due date; auto-shift rewrites `dueDate` only. */
    plannedDueDate: { type: Date },
    assignedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    notes: { type: String, trim: true, maxlength: 2000 },
    photos: {
      type: [
        new Schema(
          {
            fileId: { type: Schema.Types.ObjectId, ref: 'StoredFile', required: true },
            name: { type: String, required: true, trim: true, maxlength: 240 },
          },
          { timestamps: true },
        ),
      ],
      default: [],
    },
    sortOrder: { type: Number, default: 0 },
    completedAt: { type: Date },
  },
  { timestamps: true },
);

const projectServiceSchema = new Schema(
  {
    serviceId: { type: Schema.Types.ObjectId, ref: 'Service' },
    name: { type: String, required: true, trim: true },
    /** Expected cost from the quote line. Fixed for the life of the project. */
    cost: { type: Number, required: true, min: 0, default: 0 },
    /** Partner chosen on the quote line. Owed amount is this service's cost. */
    partnerId: { type: Schema.Types.ObjectId, ref: 'Partner' },
    partnerName: { type: String, trim: true, maxlength: 160 },
    /**
     * Actual cost incurred for this service. Recorded when the service is
     * complete so expected vs actual can be tracked.
     */
    actualCost: { type: Number, min: 0 },
    actualCostRecordedAt: { type: Date },
    actualCostRecordedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    sortOrder: { type: Number, default: 0 },
    stages: { type: [serviceStageSchema], default: [] },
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

const projectJournalNoteSchema = new Schema(
  {
    body: { type: String, required: true, trim: true, maxlength: 500 },
    noteDate: { type: Date, required: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: false },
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

const warrantySchema = new Schema(
  {
    startDate: { type: Date },
    endDate: { type: Date },
    terms: { type: String, trim: true, maxlength: 2000 },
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
    workType: { type: String, enum: WORK_TYPE_IDS, required: true },
    projectTypes: { type: [{ type: String, enum: PROJECT_SUBTYPE_IDS }], default: [] },
    status: { type: String, enum: PROJECT_STATUSES, default: 'active', required: true },
    /** Internal quote cost — not contract sell value. */
    budget: { type: Number, required: true, min: 0 },
    siteSupervisorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    projectManagerUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    fieldStaffUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    /** Designers who upload drawings. Stage assignment does not grant this. */
    designerUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    startDate: { type: Date },
    targetCompletionDate: { type: Date },
    /** Baseline completion; auto-shift rewrites `targetCompletionDate` only. */
    plannedTargetCompletionDate: { type: Date },
    scheduleStatus: {
      type: String,
      enum: SCHEDULE_STATUSES,
      default: 'on_track',
    },
    /** Days the open timeline has slipped from planned dates. */
    scheduleSlipDays: { type: Number, default: 0, min: 0 },
    completedAt: { type: Date },
    /** @deprecated Migrated into journalNotes. */
    notes: { type: String, trim: true, maxlength: 4000 },
    journalNotes: { type: [projectJournalNoteSchema], default: [] },
    recurringBilling: { type: recurringBillingSchema, default: () => ({ enabled: false }) },
    warranty: { type: warrantySchema },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    services: { type: [projectServiceSchema], default: [] },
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
