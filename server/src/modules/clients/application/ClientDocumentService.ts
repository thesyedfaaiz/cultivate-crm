import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { FileService } from '../../files/application/FileService.js';
import { ClientModel } from '../infrastructure/ClientModel.js';
import { clientLocationIdList } from '../domain/clientLocations.js';
import {
  ClientDocumentModel,
  DOCUMENT_CATEGORIES,
} from '../infrastructure/ClientDocumentModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';

const httpUrl = z
  .string()
  .trim()
  .url()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value), 'Link must start with http:// or https://');

const attachmentSchema = {
  category: z.enum(DOCUMENT_CATEGORIES).optional(),
  contractId: z.string().trim().optional().or(z.literal('')),
  projectId: z.string().trim().optional().or(z.literal('')),
};

const linkDocumentSchema = z.object({
  name: z.string().trim().min(1).max(160),
  url: httpUrl,
  note: z.string().trim().max(500).optional(),
  ...attachmentSchema,
});

const updateDocumentSchema = z.object({
  name: z.string().trim().min(1).max(160),
  url: httpUrl.optional().or(z.literal('')),
  note: z.string().trim().max(500).optional(),
  ...attachmentSchema,
});

const uploadDocumentSchema = z.object({
  name: z.string().trim().max(160).optional(),
  note: z.string().trim().max(500).optional(),
  ...attachmentSchema,
});

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

/** Contract segment is only set when uploading from the contract form. */
function assertCategoryAllowed(category: string | undefined, existing?: string | null) {
  if (category === 'contract' && existing !== 'contract') {
    throw AppError.badRequest(
      'Contract files are uploaded from the contract form, not from Documents.',
    );
  }
  if (category === 'design') {
    throw AppError.badRequest('Design files belong on the Design tab, not in Documents.');
  }
  if (existing === 'design') {
    throw AppError.badRequest('Legacy design documents cannot be edited here.');
  }
}

export class ClientDocumentService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly fileService: FileService,
  ) {}

  async list(
    actor: TenantContext,
    clientId: string,
    paging: PageQuery & {
      projectId?: string;
      contractId?: string;
      category?: string;
      unassigned?: boolean;
    },
  ) {
    await this.authorizeDocumentRead(actor, clientId, paging.projectId);
    // Older contract uploads only lived on the contract. Mirror them before listing.
    await this.ensureContractFileDocuments(actor, clientId, {
      projectId: paging.projectId,
      contractId: paging.contractId,
    });
    // The client id is checked above. The query uses that same id.
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      clientId: toObjectId(clientId, 'clientId'),
      deletedAt: null,
    };
    if (paging.projectId) filter.projectId = toObjectId(paging.projectId, 'projectId');
    if (paging.contractId) filter.contractId = toObjectId(paging.contractId, 'contractId');
    if (paging.category && (DOCUMENT_CATEGORIES as readonly string[]).includes(paging.category)) {
      filter.category = paging.category;
    }
    if (paging.unassigned) filter.projectId = null;
    const page = await paginate(
      ClientDocumentModel.find(filter).sort({ createdAt: -1 }).lean(),
      filter,
      paging,
    );
    return page;
  }

  private async ensureContractFileDocuments(
    actor: TenantContext,
    clientId: string,
    links: { projectId?: string; contractId?: string },
  ) {
    const clientObjectId = toObjectId(clientId, 'clientId');
    let contractId: Types.ObjectId | undefined;
    let projectId: Types.ObjectId | undefined;
    if (links.contractId) {
      contractId = toObjectId(links.contractId, 'contractId');
    } else if (links.projectId) {
      const project = await ProjectModel.findOne({
        _id: toObjectId(links.projectId, 'projectId'),
        organizationId: actor.organizationId,
        clientId: clientObjectId,
        deletedAt: null,
      })
        .select('_id contractId')
        .lean();
      if (!project?.contractId) return;
      projectId = project._id;
      contractId = project.contractId as Types.ObjectId;
    } else {
      return;
    }

    const contract = await ContractModel.findOne({
      _id: contractId,
      organizationId: actor.organizationId,
      clientId: clientObjectId,
      deletedAt: null,
    })
      .select('_id organizationId clientId files createdByUserId')
      .lean();
    if (!contract) return;
    if (!projectId) {
      const project = await ProjectModel.findOne({
        organizationId: actor.organizationId,
        contractId: contract._id,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      projectId = project?._id;
    }

    for (const file of contract.files ?? []) {
      const existing = await ClientDocumentModel.findOne({
        organizationId: actor.organizationId,
        contractId: contract._id,
        fileId: file.fileId,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (existing) {
        if (projectId) {
          await ClientDocumentModel.updateOne(
            { _id: existing._id, projectId: null },
            { $set: { projectId } },
          );
        }
        continue;
      }
      await ClientDocumentModel.create({
        organizationId: actor.organizationId,
        clientId: contract.clientId,
        contractId: contract._id,
        projectId,
        category: 'contract',
        name: String(file.name || 'Contract file').slice(0, 160),
        fileId: file.fileId,
        addedByUserId: contract.createdByUserId ?? actor.userId,
      });
    }
  }

  async create(actor: TenantContext, clientId: string, raw: unknown) {
    const input = linkDocumentSchema.parse(raw);
    assertCategoryAllowed(input.category);
    const client = await this.authorizeDocumentWrite(actor, clientId, input.projectId);
    const links = await this.resolveLinks(actor, client._id, input);
    const document = await ClientDocumentModel.create({
      organizationId: actor.organizationId,
      clientId: client._id,
      name: input.name,
      url: input.url,
      note: input.note || undefined,
      category: input.category ?? 'general',
      ...links,
      addedByUserId: actor.userId,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.documents.create',
      resourceType: 'client_document',
      resourceId: String(document._id),
      summary: `Added document "${document.name}" on ${client.name}`,
      metadata: { clientId: String(client._id) },
    });

    return document.toObject();
  }

  async createFromFile(
    actor: TenantContext,
    clientId: string,
    file: { buffer: Buffer; type: string; name: string },
    rawOptions: unknown,
  ) {
    const options = uploadDocumentSchema.parse(rawOptions ?? {});
    assertCategoryAllowed(options.category);
    const client = await this.authorizeDocumentWrite(actor, clientId, options.projectId);
    const links = await this.resolveLinks(actor, client._id, options);
    const stored = await this.fileService.store(
      actor,
      'client_document',
      file.type,
      file.name,
      file.buffer,
    );
    const document = await ClientDocumentModel.create({
      organizationId: actor.organizationId,
      clientId: client._id,
      name: (options.name?.trim() || stored.originalName).slice(0, 160),
      fileId: stored._id,
      note: options.note?.trim() || undefined,
      category: options.category ?? 'general',
      ...links,
      addedByUserId: actor.userId,
    });
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.documents.create',
      resourceType: 'client_document',
      resourceId: String(document._id),
      summary: `Uploaded document "${document.name}" on ${client.name}`,
      metadata: { clientId: String(client._id) },
    });
    return document.toObject();
  }

  async attachFile(
    actor: TenantContext,
    clientId: string,
    documentId: string,
    file: { buffer: Buffer; type: string; name: string },
    rawOptions: unknown,
  ) {
    const options = uploadDocumentSchema.parse(rawOptions ?? {});
    const existing = await ClientDocumentModel.findOne({
      _id: toObjectId(documentId, 'documentId'),
      organizationId: actor.organizationId,
      clientId: toObjectId(clientId, 'clientId'),
      deletedAt: null,
    });
    if (!existing) throw AppError.notFound('Document not found');
    if (existing.category === 'contract') {
      throw AppError.badRequest('Replace contract files from the contract form.');
    }
    assertCategoryAllowed(options.category, existing.category);
    const client = await this.authorizeDocumentWrite(
      actor,
      clientId,
      options.projectId || (existing.projectId ? String(existing.projectId) : undefined),
    );
    const document = existing;

    const previousFileId = document.fileId ? String(document.fileId) : undefined;
    const stored = await this.fileService.store(
      actor,
      'client_document',
      file.type,
      file.name,
      file.buffer,
    );
    const name = (options.name?.trim() || document.name).slice(0, 160);
    const note = options.note !== undefined ? options.note.trim() || undefined : document.note || undefined;

    document.name = name;
    document.fileId = stored._id;
    document.note = note;
    if (options.category) document.category = options.category;
    if (options.contractId !== undefined || options.projectId !== undefined) {
      const links = await this.resolveLinks(actor, client._id, {
        contractId: options.contractId ?? (document.contractId ? String(document.contractId) : ''),
        projectId: options.projectId ?? (document.projectId ? String(document.projectId) : ''),
      });
      document.contractId = links.contractId;
      document.projectId = links.projectId;
    }
    await document.save();
    const unset: Record<string, 1> = { url: 1 };
    if (!note) unset.note = 1;
    await ClientDocumentModel.updateOne({ _id: document._id }, { $unset: unset });
    if (previousFileId && previousFileId !== String(stored._id)) {
      await this.fileService.discard(actor, previousFileId);
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.documents.update',
      resourceType: 'client_document',
      resourceId: String(document._id),
      summary: previousFileId
        ? `Replaced the file on "${name}" for ${client.name}`
        : `Stored an uploaded file on "${name}" for ${client.name}`,
      metadata: { clientId: String(client._id) },
    });

    const saved = await ClientDocumentModel.findById(document._id).lean();
    if (!saved) throw AppError.notFound('Document not found');
    return saved;
  }

  async update(actor: TenantContext, clientId: string, documentId: string, raw: unknown) {
    const input = updateDocumentSchema.parse(raw);
    const document = await ClientDocumentModel.findOne({
      _id: toObjectId(documentId, 'documentId'),
      organizationId: actor.organizationId,
      clientId: toObjectId(clientId, 'clientId'),
      deletedAt: null,
    });
    if (!document) throw AppError.notFound('Document not found');
    assertCategoryAllowed(input.category, document.category);
    const client = await this.authorizeDocumentWrite(
      actor,
      clientId,
      input.projectId || (document.projectId ? String(document.projectId) : undefined),
    );

    document.name = input.name;
    if (!document.fileId) {
      if (!input.url) throw AppError.badRequest('Link must start with http:// or https://');
      document.url = input.url;
    }
    document.note = input.note || undefined;
    // Contract segment stays locked; only the contract form creates that segment.
    if (input.category && document.category !== 'contract') document.category = input.category;
    if (input.contractId !== undefined || input.projectId !== undefined) {
      const links = await this.resolveLinks(actor, client._id, {
        contractId: input.contractId ?? (document.contractId ? String(document.contractId) : ''),
        projectId: input.projectId ?? (document.projectId ? String(document.projectId) : ''),
      });
      document.contractId = links.contractId;
      document.projectId = links.projectId;
    }
    await document.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.documents.update',
      resourceType: 'client_document',
      resourceId: String(document._id),
      summary: `Updated document "${document.name}" on ${client.name}`,
      metadata: { clientId: String(client._id) },
    });

    return document.toObject();
  }

  async remove(actor: TenantContext, clientId: string, documentId: string) {
    const document = await ClientDocumentModel.findOne({
      _id: toObjectId(documentId, 'documentId'),
      organizationId: actor.organizationId,
      clientId: toObjectId(clientId, 'clientId'),
      deletedAt: null,
    });
    if (!document) throw AppError.notFound('Document not found');
    const client = await this.authorizeDocumentWrite(
      actor,
      clientId,
      document.projectId ? String(document.projectId) : undefined,
    );

    document.deletedAt = new Date();
    await document.save();
    const storedFileId = document.fileId ? String(document.fileId) : undefined;
    if (document.category === 'contract' && document.contractId && document.fileId) {
      await ContractModel.updateOne(
        {
          _id: document.contractId,
          organizationId: actor.organizationId,
          deletedAt: null,
        },
        { $pull: { files: { fileId: document.fileId } } },
      );
    }
    if (storedFileId) await this.fileService.discard(actor, storedFileId);

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'clients.documents.delete',
      resourceType: 'client_document',
      resourceId: String(document._id),
      summary: `Removed document "${document.name}" on ${client.name}`,
      metadata: { clientId: String(client._id) },
    });

    return { id: String(document._id), deleted: true };
  }

  private async authorizeDocumentRead(actor: TenantContext, clientId: string, projectId?: string) {
    if (this.permissionResolver.hasPermission(actor, 'clients.view')) {
      await this.loadClient(actor, clientId, 'clients.view');
      return;
    }
    if (projectId && this.permissionResolver.hasPermission(actor, 'projects.view')) {
      await this.assertProjectDocumentAccess(actor, clientId, projectId);
      return;
    }
    throw AppError.forbidden('Missing permission: clients.view');
  }

  private async authorizeDocumentWrite(actor: TenantContext, clientId: string, projectId?: string) {
    if (this.permissionResolver.hasPermission(actor, 'clients.update')) {
      return this.loadClient(actor, clientId, 'clients.update');
    }
    const canFile =
      this.permissionResolver.hasPermission(actor, 'drawings.upload') ||
      this.permissionResolver.hasPermission(actor, 'media.upload');
    if (canFile && projectId && this.permissionResolver.hasPermission(actor, 'projects.view')) {
      await this.assertProjectDocumentAccess(actor, clientId, projectId);
      const client = await ClientModel.findOne({
        _id: toObjectId(clientId, 'clientId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      });
      if (!client) throw AppError.notFound('Client not found');
      return client;
    }
    throw AppError.forbidden('Missing permission: clients.update');
  }

  private async assertProjectDocumentAccess(actor: TenantContext, clientId: string, projectId: string) {
    const project = await ProjectModel.findOne({
      _id: toObjectId(projectId, 'projectId'),
      organizationId: actor.organizationId,
      clientId: toObjectId(clientId, 'clientId'),
      deletedAt: null,
    }).lean();
    if (!project) throw AppError.notFound('Project not found');
    const stageAssignees = (project.services ?? []).flatMap((service) =>
      (service.stages ?? []).flatMap((stage) => stage.assignedUserIds ?? []),
    );
    this.permissionResolver.assertResourceAccess(actor, 'projects.view', {
      locationId: String(project.locationId),
      assignedUserIds: [
        project.projectManagerUserId,
        project.createdByUserId,
        ...(project.fieldStaffUserIds ?? []),
        ...(project.designerUserIds ?? []),
        ...stageAssignees,
      ]
        .filter(Boolean)
        .map((id) => String(id)),
    });
  }

  private async resolveLinks(
    actor: TenantContext,
    clientId: Types.ObjectId,
    input: { contractId?: string; projectId?: string },
  ) {
    let contractId: Types.ObjectId | undefined;
    let projectId: Types.ObjectId | undefined;
    if (input.contractId) {
      const contract = await ContractModel.findOne({
        _id: toObjectId(input.contractId, 'contractId'),
        organizationId: actor.organizationId,
        clientId,
        deletedAt: null,
      }).lean();
      if (!contract) throw AppError.badRequest('That contract is not on this client');
      contractId = contract._id;
    }
    if (input.projectId) {
      const project = await ProjectModel.findOne({
        _id: toObjectId(input.projectId, 'projectId'),
        organizationId: actor.organizationId,
        clientId,
        deletedAt: null,
      }).lean();
      if (!project) throw AppError.badRequest('That project is not on this client');
      projectId = project._id;
    }
    return { contractId, projectId };
  }

  private async loadClient(actor: TenantContext, clientId: string, permissionKey: string) {
    const client = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!client) throw AppError.notFound('Client not found');
    this.permissionResolver.assertResourceAccess(actor, permissionKey, {
      locationIds: clientLocationIdList(client),
    });
    return client;
  }
}
