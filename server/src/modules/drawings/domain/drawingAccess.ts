import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { DrawingModel } from '../infrastructure/DrawingModel.js';

type AccessProject = {
  locationId?: Types.ObjectId | null;
  siteSupervisorUserId?: Types.ObjectId | null;
  projectManagerUserId?: Types.ObjectId | null;
  fieldStaffUserIds?: Types.ObjectId[] | null;
  designerUserIds?: Array<Types.ObjectId | { _id?: Types.ObjectId }> | null;
  createdByUserId?: Types.ObjectId | null;
  services?: Array<{ stages?: Array<{ assignedUserIds?: Types.ObjectId[] | null }> }> | null;
};

/** Field staff and site supervisors can open approved files only. */
export function seesApprovedDrawingsOnly(actor: TenantContext, resolver: PermissionResolver) {
  return (
    resolver.hasPermission(actor, 'drawings.view') &&
    !resolver.hasPermission(actor, 'drawings.upload') &&
    !resolver.hasPermission(actor, 'drawings.approve')
  );
}

export function canCommentOnDrawings(actor: TenantContext, resolver: PermissionResolver) {
  return (
    resolver.hasPermission(actor, 'drawings.upload') || resolver.hasPermission(actor, 'drawings.approve')
  );
}

function designerUploadOnly(actor: TenantContext) {
  return actor.permissions.has('drawings.upload') && !actor.permissions.has('drawings.approve');
}

/** Projects this person may open drawings for. Designers match the designer field only. */
export function drawingProjectFilter(actor: TenantContext): Record<string, unknown> {
  const grant = actor.permissions.get('drawings.view');
  if (!grant) throw AppError.forbidden('Missing permission: drawings.view');

  if (grant.scope === 'organization') return {};

  if (grant.scope === 'location') {
    if (actor.locationIds.length === 0) return {};
    return { locationId: { $in: actor.locationIds.map((id) => new Types.ObjectId(id)) } };
  }

  const userId = new Types.ObjectId(actor.userId);
  if (designerUploadOnly(actor)) return { designerUserIds: userId };
  return {
    $or: [
      { siteSupervisorUserId: userId },
      { projectManagerUserId: userId },
      { fieldStaffUserIds: userId },
      { designerUserIds: userId },
      { createdByUserId: userId },
      { 'services.stages.assignedUserIds': userId },
    ],
  };
}

export function assertDrawingProject(
  actor: TenantContext,
  project: AccessProject,
  resolver: PermissionResolver,
) {
  const grant = actor.permissions.get('drawings.view');
  if (!grant) throw AppError.forbidden('Missing permission: drawings.view');
  const locationId = project.locationId ? String(project.locationId) : '';

  if (grant.scope === 'organization' || grant.scope === 'location') {
    resolver.assertResourceAccess(actor, 'drawings.view', { locationId });
    return;
  }

  const assigned = designerUploadOnly(actor)
    ? (project.designerUserIds ?? [])
    : [
        project.siteSupervisorUserId,
        project.projectManagerUserId,
        project.createdByUserId,
        ...(project.fieldStaffUserIds ?? []),
        ...(project.designerUserIds ?? []),
        ...(project.services ?? []).flatMap((service) =>
          (service.stages ?? []).flatMap((stage) => stage.assignedUserIds ?? []),
        ),
      ];

  resolver.assertResourceAccess(actor, 'drawings.view', {
    locationId,
    assignedUserIds: assigned.filter(Boolean).map((id) => {
      if (id && typeof id === 'object' && '_id' in id && id._id) return String(id._id);
      return String(id);
    }),
  });
}

export async function assertDrawingFileAccess(
  actor: TenantContext,
  fileId: string,
  resolver: PermissionResolver,
) {
  const drawing = await DrawingModel.findOne({
    organizationId: actor.organizationId,
    deletedAt: null,
    'versions.fileId': new Types.ObjectId(fileId),
  })
    .select('projectId versions.fileId versions.status')
    .lean();
  if (!drawing) throw AppError.notFound('File not found');

  const project = await ProjectModel.findOne({
    _id: drawing.projectId,
    organizationId: actor.organizationId,
    deletedAt: null,
  })
    .select(
      'locationId siteSupervisorUserId projectManagerUserId fieldStaffUserIds designerUserIds createdByUserId services.stages.assignedUserIds',
    )
    .lean();
  if (!project) throw AppError.notFound('File not found');
  assertDrawingProject(actor, project, resolver);

  if (seesApprovedDrawingsOnly(actor, resolver)) {
    const version = (drawing.versions ?? []).find((item) => String(item.fileId) === fileId);
    if (!version || version.status !== 'approved') throw AppError.notFound('File not found');
  }
}
