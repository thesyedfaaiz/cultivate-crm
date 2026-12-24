import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import type { StoragePort } from '../../../infrastructure/storage/StoragePort.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import {
  extensionFor,
  sniffedType,
  uploadPermission,
  viewPermission,
  type FilePurpose,
} from '../domain/fileKinds.js';
import { FileModel } from '../infrastructure/FileModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { ClientDocumentModel } from '../../clients/infrastructure/ClientDocumentModel.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { clientLocationIdList } from '../../clients/domain/clientLocations.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { assertDrawingFileAccess } from '../../drawings/domain/drawingAccess.js';

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_STAGE_MEDIA_BYTES = 40 * 1024 * 1024;

function safeOriginalName(name: string, extension: string) {
  const base = (name.split(/[/\\]/).pop() || 'file').replace(/[^\w.\- ()]+/g, '').slice(0, 180);
  return base || `file.${extension}`;
}

export class FileService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly storage: StoragePort,
  ) {}

  async store(
    actor: TenantContext,
    purpose: FilePurpose,
    declaredType: string,
    originalName: string,
    buffer: Buffer,
  ) {
    if (purpose === 'stage_photo') {
      const allowed =
        this.permissionResolver.hasPermission(actor, 'media.upload') ||
        this.permissionResolver.hasPermission(actor, 'stages.manage');
      if (!allowed) throw AppError.forbidden('Missing permission: media.upload');
    } else {
      this.permissionResolver.requirePermission(actor, uploadPermission(purpose));
    }
    if (buffer.length === 0) throw AppError.badRequest('Choose a file');
    const maxBytes = purpose === 'stage_photo' ? MAX_STAGE_MEDIA_BYTES : MAX_BYTES;
    if (buffer.length > maxBytes) {
      throw AppError.badRequest(
        purpose === 'stage_photo'
          ? 'Photo or video must be 40 MB or smaller'
          : 'File must be 12 MB or smaller',
      );
    }
    // The browser labels a file from its extension. A ".jpg" is often WebP bytes,
    // and some systems send image/jpg instead of image/jpeg. The bytes decide.
    void declaredType;
    const sniffed = sniffedType(buffer);
    const extension = sniffed ? extensionFor(purpose, sniffed) : null;
    if (!sniffed || !extension) {
      throw AppError.badRequest(
        purpose === 'stage_photo'
          ? 'Upload a PNG, JPEG, WebP photo or an MP4 / WebM / MOV video'
          : 'Upload a PNG, JPEG, WebP, or PDF file',
      );
    }

    const stored = await this.storage.put({
      organizationId: actor.organizationId,
      folder: purpose,
      fileName: `file.${extension}`,
      contentType: sniffed,
      buffer,
    });
    const file = await FileModel.create({
      organizationId: actor.organizationId,
      key: stored.key,
      originalName: safeOriginalName(originalName, extension),
      contentType: sniffed,
      size: buffer.length,
      purpose,
      createdByUserId: actor.userId,
    });
    return file.toObject();
  }

  /** Full-resolution stage photo for signed email links (no staff session). */
  async openSharedEmailMedia(organizationId: string, fileId: string) {
    if (!Types.ObjectId.isValid(fileId)) throw AppError.badRequest('Invalid file');
    const file = await FileModel.findOne({
      _id: fileId,
      organizationId,
      deletedAt: null,
      purpose: 'stage_photo',
    }).lean();
    if (!file) throw AppError.notFound('File not found');

    const linked = await ProjectModel.findOne({
      organizationId,
      deletedAt: null,
      'services.stages.photos.fileId': fileId,
    })
      .select('_id')
      .lean();
    if (!linked) throw AppError.notFound('File not found');

    const buffer = await this.storage.read(file.key);
    if (!buffer) throw AppError.notFound('File not found');
    return { file, buffer };
  }

  async open(actor: TenantContext, fileId: string) {
    if (!Types.ObjectId.isValid(fileId)) throw AppError.badRequest('Invalid file');
    const file = await FileModel.findOne({
      _id: fileId,
      organizationId: actor.organizationId,
      deletedAt: null,
    }).lean();
    if (!file) throw AppError.notFound('File not found');
    const purpose = file.purpose as FilePurpose;
    this.permissionResolver.requirePermission(actor, viewPermission(purpose));
    await this.assertParentAccess(actor, purpose, String(file._id));
    const buffer = await this.storage.read(file.key);
    if (!buffer) throw AppError.notFound('File not found');
    return { file, buffer };
  }

  async openForPortal(actor: TenantContext, fileId: string) {
    const clientId = this.permissionResolver.requirePortalActor(actor);
    if (!Types.ObjectId.isValid(fileId)) throw AppError.notFound('File not found');
    const file = await FileModel.findOne({ _id: fileId, organizationId: actor.organizationId, deletedAt: null, purpose: { $in: ['stage_photo', 'client_document', 'contract_file'] } }).lean();
    if (!file) throw AppError.notFound('File not found');
    const base = { organizationId: actor.organizationId, clientId, deletedAt: null };
    let allowed = false;
    if (file.purpose === 'stage_photo') {
      allowed = Boolean(await ProjectModel.exists({ ...base, 'services.stages.photos.fileId': file._id }));
    } else if (file.purpose === 'client_document') {
      allowed = Boolean(await ClientDocumentModel.exists({ ...base, fileId: file._id }));
    } else if (file.purpose === 'contract_file') {
      allowed = Boolean(await ContractModel.exists({ ...base, 'files.fileId': file._id }));
    }
    if (!allowed) throw AppError.notFound('File not found');
    const buffer = await this.storage.read(file.key);
    if (!buffer) throw AppError.notFound('File not found');
    return { file, buffer };
  }

  private async assertParentAccess(actor: TenantContext, purpose: FilePurpose, fileId: string) {
    if (purpose === 'stage_photo') {
      const project = await ProjectModel.findOne({
        organizationId: actor.organizationId,
        deletedAt: null,
        'services.stages.photos.fileId': fileId,
      })
        .select(
          'locationId projectManagerUserId fieldStaffUserIds designerUserIds createdByUserId',
        )
        .lean();
      if (!project) throw AppError.notFound('File not found');
      // Stage managers already have stages.manage; allow open without projects.view edge cases.
      if (
        this.permissionResolver.hasPermission(actor, 'stages.manage') ||
        this.permissionResolver.hasPermission(actor, 'media.upload')
      ) {
        return;
      }
      const assignedUserIds = [
        project.projectManagerUserId,
        project.createdByUserId,
        ...(project.fieldStaffUserIds ?? []),
        ...(project.designerUserIds ?? []),
      ]
        .filter(Boolean)
        .map((id) => String(id));
      this.permissionResolver.assertResourceAccess(actor, 'projects.view', {
        locationId: String(project.locationId),
        assignedUserIds,
      });
      return;
    }

    if (purpose === 'client_document') {
      const document = await ClientDocumentModel.findOne({
        organizationId: actor.organizationId,
        fileId,
        deletedAt: null,
      }).lean();
      if (!document) throw AppError.notFound('File not found');
      const client = await ClientModel.findOne({
        _id: document.clientId,
        organizationId: actor.organizationId,
        deletedAt: null,
      })
        .select('locationId locationIds')
        .lean();
      if (!client) throw AppError.notFound('File not found');
      this.permissionResolver.assertResourceAccess(actor, 'clients.view', {
        locationIds: clientLocationIdList(client),
      });
      return;
    }

    if (purpose === 'drawing') {
      await assertDrawingFileAccess(actor, fileId, this.permissionResolver);
      return;
    }

    const contract = await ContractModel.findOne({
      organizationId: actor.organizationId,
      deletedAt: null,
      'files.fileId': fileId,
    })
      .select('locationId')
      .lean();
    if (!contract) throw AppError.notFound('File not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.view', {
      locationId: String(contract.locationId),
    });
  }

  async discard(actor: TenantContext, fileId: string) {
    if (!Types.ObjectId.isValid(fileId)) return;
    const file = await FileModel.findOne({
      _id: fileId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!file) return;
    file.deletedAt = new Date();
    await file.save();
    await this.storage.delete(file.key);
  }
}
