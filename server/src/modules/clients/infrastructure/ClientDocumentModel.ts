import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

export const DOCUMENT_CATEGORIES = ['general', 'contract', 'design'] as const;

const clientDocumentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project' },
    contractId: { type: Schema.Types.ObjectId, ref: 'Contract' },
    category: { type: String, enum: DOCUMENT_CATEGORIES, default: 'general' },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    url: { type: String, trim: true, maxlength: 2000 },
    fileId: { type: Schema.Types.ObjectId, ref: 'StoredFile' },
    note: { type: String, trim: true, maxlength: 500 },
    addedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

clientDocumentSchema.index({ organizationId: 1, clientId: 1, deletedAt: 1, createdAt: -1 });
clientDocumentSchema.index({ organizationId: 1, clientId: 1, projectId: 1, category: 1, deletedAt: 1 });
clientDocumentSchema.index({ organizationId: 1, contractId: 1, category: 1, deletedAt: 1 });

export type ClientDocumentRecord = InferSchemaType<typeof clientDocumentSchema> & {
  _id: Types.ObjectId;
};

export const ClientDocumentModel = model('ClientDocument', clientDocumentSchema);
