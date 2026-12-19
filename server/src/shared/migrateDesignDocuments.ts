import { Types } from 'mongoose';
import { ClientDocumentModel } from '../modules/clients/infrastructure/ClientDocumentModel.js';
import { ContractModel } from '../modules/contracts/infrastructure/ContractModel.js';
import { FileModel } from '../modules/files/infrastructure/FileModel.js';
import { ProjectModel } from '../modules/projects/infrastructure/ProjectModel.js';
import { DrawingModel } from '../modules/drawings/infrastructure/DrawingModel.js';

type MigrationStats = {
  scanned: number;
  created: number;
  skippedExisting: number;
  skippedNoFile: number;
  archivedDocuments: number;
};

/**
 * Moves legacy client documents (segment Design) into the unified design module.
 * Idempotent: skips when a design already references the same stored file.
 */
export async function migrateDesignDocumentsToDrawings(): Promise<MigrationStats> {
  const stats: MigrationStats = {
    scanned: 0,
    created: 0,
    skippedExisting: 0,
    skippedNoFile: 0,
    archivedDocuments: 0,
  };

  const docs = await ClientDocumentModel.find({
    category: 'design',
    deletedAt: null,
  }).lean();

  for (const doc of docs) {
    stats.scanned += 1;
    const fileId = doc.fileId ? String(doc.fileId) : '';
    if (!fileId) {
      stats.skippedNoFile += 1;
      await ClientDocumentModel.updateOne({ _id: doc._id }, { $set: { deletedAt: new Date() } });
      stats.archivedDocuments += 1;
      continue;
    }

    const already = await DrawingModel.findOne({
      organizationId: doc.organizationId,
      deletedAt: null,
      'versions.fileId': doc.fileId,
    })
      .select('_id')
      .lean();
    if (already) {
      stats.skippedExisting += 1;
      await ClientDocumentModel.updateOne(
        { _id: doc._id },
        { $set: { deletedAt: new Date() } },
      );
      stats.archivedDocuments += 1;
      continue;
    }

    const stored = await FileModel.findById(doc.fileId).lean();
    if (!stored) {
      stats.skippedNoFile += 1;
      await ClientDocumentModel.updateOne({ _id: doc._id }, { $set: { deletedAt: new Date() } });
      stats.archivedDocuments += 1;
      continue;
    }

    let contractId = doc.contractId ? (doc.contractId as Types.ObjectId) : undefined;
    let projectId = doc.projectId ? (doc.projectId as Types.ObjectId) : undefined;
    let locationId: Types.ObjectId | undefined;
    const clientId = doc.clientId as Types.ObjectId;

    if (contractId) {
      const contract = await ContractModel.findById(contractId).select('locationId clientId').lean();
      if (contract) locationId = contract.locationId as Types.ObjectId;
    }
    if (!locationId && projectId) {
      const project = await ProjectModel.findById(projectId).select('locationId contractId').lean();
      if (project) {
        locationId = project.locationId as Types.ObjectId;
        if (!contractId && project.contractId) contractId = project.contractId as Types.ObjectId;
      }
    }
    if (!locationId || !contractId) {
      stats.skippedNoFile += 1;
      await ClientDocumentModel.updateOne({ _id: doc._id }, { $set: { deletedAt: new Date() } });
      stats.archivedDocuments += 1;
      continue;
    }

    const uploadedBy =
      doc.addedByUserId && Types.ObjectId.isValid(String(doc.addedByUserId))
        ? (doc.addedByUserId as Types.ObjectId)
        : new Types.ObjectId();
    const now = doc.createdAt ? new Date(doc.createdAt as Date) : new Date();
    const name = (doc.name?.trim() || stored.originalName || 'Client design').slice(0, 160);

    await DrawingModel.create({
      organizationId: doc.organizationId,
      projectId: projectId ?? undefined,
      contractId,
      clientId,
      locationId,
      type: 'site',
      name,
      status: 'approved',
      currentVersionNumber: 1,
      latestApprovedVersionNumber: 1,
      lastApprovedAt: now,
      versions: [
        {
          number: 1,
          fileId: stored._id,
          fileName: stored.originalName || name,
          contentType: stored.contentType || 'application/octet-stream',
          note: doc.note?.trim() || 'Imported from contract documents',
          status: 'approved',
          uploadedByUserId: uploadedBy,
          uploadedAt: now,
          decidedByUserId: uploadedBy,
          decidedAt: now,
        },
      ],
      comments: [],
      createdByUserId: uploadedBy,
    });
    stats.created += 1;

    await ClientDocumentModel.updateOne({ _id: doc._id }, { $set: { deletedAt: now } });
    stats.archivedDocuments += 1;
  }

  return stats;
}