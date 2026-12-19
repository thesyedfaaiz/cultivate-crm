import { Types } from 'mongoose';
import { DrawingModel } from '../modules/drawings/infrastructure/DrawingModel.js';
import { ProjectModel } from '../modules/projects/infrastructure/ProjectModel.js';

export type SyncDrawingLinksStats = {
  scanned: number;
  setProjectId: number;
  setContractId: number;
  unchanged: number;
};

/**
 * Ensures design rows link to both contract and project when a project exists for that contract.
 * Idempotent.
 */
export async function syncDrawingContractProjectLinks(): Promise<SyncDrawingLinksStats> {
  const stats: SyncDrawingLinksStats = {
    scanned: 0,
    setProjectId: 0,
    setContractId: 0,
    unchanged: 0,
  };

  const drawings = await DrawingModel.find({ deletedAt: null })
    .select('_id organizationId contractId projectId')
    .lean();

  for (const drawing of drawings) {
    stats.scanned += 1;
    const updates: { projectId?: Types.ObjectId; contractId?: Types.ObjectId } = {};

    if (drawing.projectId && !drawing.contractId) {
      const project = await ProjectModel.findOne({
        _id: drawing.projectId,
        organizationId: drawing.organizationId,
        deletedAt: null,
      })
        .select('contractId')
        .lean();
      if (project?.contractId) {
        updates.contractId = project.contractId as Types.ObjectId;
      }
    }

    if (drawing.contractId) {
      if (!drawing.projectId && !updates.projectId) {
        const project = await ProjectModel.findOne({
          organizationId: drawing.organizationId,
          contractId: drawing.contractId,
          deletedAt: null,
        })
          .select('_id')
          .lean();
        if (project) updates.projectId = project._id;
      }
    }

    if (Object.keys(updates).length === 0) {
      stats.unchanged += 1;
      continue;
    }
    await DrawingModel.updateOne({ _id: drawing._id }, { $set: updates });
    if (updates.projectId) stats.setProjectId += 1;
    if (updates.contractId) stats.setContractId += 1;
  }

  return stats;
}