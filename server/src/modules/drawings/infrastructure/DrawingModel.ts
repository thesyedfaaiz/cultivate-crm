import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const DRAWING_TYPES = [
  'site',
  'housing',
  'landscape',
  'grading',
  'irrigation',
  'lighting',
  'planting',
  'details',
] as const;

export const DRAWING_STATUSES = ['pending_approval', 'revision_requested', 'approved'] as const;

const versionSchema = new Schema(
  {
    number: { type: Number, required: true, min: 1 },
    fileId: { type: Schema.Types.ObjectId, ref: 'StoredFile', required: true },
    fileName: { type: String, required: true, trim: true, maxlength: 240 },
    contentType: { type: String, required: true },
    note: { type: String, trim: true, maxlength: 2000 },
    status: { type: String, enum: DRAWING_STATUSES, required: true },
    uploadedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, required: true },
    decidedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    revisionRemark: { type: String, trim: true, maxlength: 2000 },
  },
  { _id: false },
);

const commentSchema = new Schema(
  {
    versionNumber: { type: Number, required: true, min: 1 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    authorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

const drawingSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract', index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true },
    locationId: { type: Schema.Types.ObjectId, ref: 'Location', required: true, index: true },
    type: { type: String, enum: DRAWING_TYPES, required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    dueDate: { type: Date },
    status: { type: String, enum: DRAWING_STATUSES, required: true },
    currentVersionNumber: { type: Number, required: true, min: 1 },
    latestApprovedVersionNumber: { type: Number, min: 1 },
    lastApprovedAt: { type: Date },
    versions: { type: [versionSchema], required: true },
    comments: { type: [commentSchema], default: [] },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

drawingSchema.index({ organizationId: 1, projectId: 1, deletedAt: 1, updatedAt: -1 });
drawingSchema.index({ organizationId: 1, contractId: 1, deletedAt: 1, updatedAt: -1 });

drawingSchema.pre('validate', function validateAnchor() {
  if (!this.projectId && !this.contractId) {
    throw new Error('Design must be linked to a project or contract');
  }
});
drawingSchema.index({ organizationId: 1, status: 1, deletedAt: 1 });
drawingSchema.index({ organizationId: 1, 'versions.fileId': 1 });

export type DrawingDocument = InferSchemaType<typeof drawingSchema> & { _id: Types.ObjectId };

export const DrawingModel = model('Drawing', drawingSchema);
