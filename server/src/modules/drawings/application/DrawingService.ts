import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { countBy, paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { RoleModel } from '../../access/infrastructure/RoleModel.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { CommunicationService } from '../../communications/application/CommunicationService.js';
import { FileService } from '../../files/application/FileService.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import {
  assertContractDesignAccess,
  assertDrawingProject,
  canCommentOnDrawings,
  drawingProjectFilter,
  seesApprovedDrawingsOnly,
} from '../domain/drawingAccess.js';
import { DRAWING_STATUSES, DRAWING_TYPES, DrawingModel } from '../infrastructure/DrawingModel.js';

const objectIdString = z.string().min(1);

export const patchDrawingSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    type: z.enum(DRAWING_TYPES).optional(),
    dueDate: z.string().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Nothing to update' });

export const revisionSchema = z.object({
  remark: z.string().trim().min(1).max(2000),
});

export const commentSchema = z.object({
  versionNumber: z.number().int().min(1),
  body: z.string().trim().min(1).max(2000),
});

type DrawingStatus = (typeof DRAWING_STATUSES)[number];
type DrawingType = (typeof DRAWING_TYPES)[number];

type PopUser = { _id: Types.ObjectId; firstName?: string; lastName?: string };

type VersionRow = {
  number: number;
  fileId: Types.ObjectId;
  fileName: string;
  contentType: string;
  note?: string;
  status: DrawingStatus;
  uploadedByUserId: Types.ObjectId | PopUser;
  uploadedAt: Date;
  decidedByUserId?: Types.ObjectId | PopUser | null;
  decidedAt?: Date;
  revisionRemark?: string;
};

type CommentRow = {
  _id: Types.ObjectId;
  versionNumber: number;
  body: string;
  authorUserId: Types.ObjectId | PopUser;
  createdAt?: Date;
};

type PopProject = {
  _id: Types.ObjectId;
  projectNumber?: string;
  title?: string;
  clientId?: { name?: string } | Types.ObjectId;
};

type DrawingRow = {
  _id: Types.ObjectId;
  projectId?: Types.ObjectId | PopProject | null;
  contractId?: Types.ObjectId | (PopProject & { contractNumber?: string }) | null;
  type: DrawingType;
  name: string;
  dueDate?: Date | null;
  status: DrawingStatus;
  currentVersionNumber: number;
  latestApprovedVersionNumber?: number;
  lastApprovedAt?: Date;
  versions: VersionRow[];
  comments?: CommentRow[];
  updatedAt?: Date;
};

type StoredProject = {
  _id: Types.ObjectId;
  locationId: Types.ObjectId;
  clientId: Types.ObjectId | { _id?: Types.ObjectId; name?: string };
  projectNumber: string;
  title: string;
  projectManagerUserId?: Types.ObjectId | null;
  designerUserIds?: Array<Types.ObjectId | PopUser> | null;
  fieldStaffUserIds?: Types.ObjectId[] | null;
  createdByUserId?: Types.ObjectId | null;
  services?: Array<{ stages?: Array<{ assignedUserIds?: Types.ObjectId[] | null }> }> | null;
};

type StoredContract = {
  _id: Types.ObjectId;
  locationId: Types.ObjectId;
  clientId: Types.ObjectId | { _id?: Types.ObjectId; name?: string };
  contractNumber: string;
  title: string;
};

type DesignMailContext = {
  locationId: Types.ObjectId;
  clientId: StoredProject['clientId'];
  projectId?: string;
  label: string;
  designerUserIds?: Array<Types.ObjectId | PopUser> | null;
  projectManagerUserId?: Types.ObjectId | null;
};

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDay(value?: string | null) {
  if (value == null || value === '') return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw AppError.badRequest('Invalid date');
  return new Date(`${value}T00:00:00.000Z`);
}

function dayString(value?: Date | null) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function utcMonthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function isOverdue(due: Date | null | undefined, status: DrawingStatus) {
  if (!due || status === 'approved') return false;
  return new Date(due).getTime() < utcToday().getTime();
}

function userDto(value: unknown) {
  if (value && typeof value === 'object' && 'firstName' in value) {
    const user = value as PopUser;
    return {
      _id: String(user._id),
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
    };
  }
  return { _id: value ? String(value) : '', firstName: '', lastName: '' };
}

function userName(value: Types.ObjectId | PopUser | null | undefined) {
  const user = userDto(value);
  const name = `${user.firstName} ${user.lastName}`.trim();
  return name || 'Someone';
}

function clientNameOf(client: StoredProject['clientId'] | PopProject['clientId']) {
  if (client && typeof client === 'object' && 'name' in client) return client.name?.trim() || 'Client';
  return 'Client';
}

function projectOf(row: DrawingRow): PopProject | null {
  if (row.projectId && typeof row.projectId === 'object' && '_id' in row.projectId && 'projectNumber' in row.projectId) {
    return row.projectId;
  }
  return null;
}

export class DrawingService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly fileService: FileService,
    private readonly communicationService: CommunicationService,
  ) {}

  async list(
    actor: TenantContext,
    query: { projectId?: string; contractId?: string; type?: string; status?: string; q?: string } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'drawings.view');
    const approvedOnly = seesApprovedDrawingsOnly(actor, this.permissionResolver);
    await this.syncDrawingLinksForScope(actor, query);
    const base: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...(await this.drawingListAnchorFilter(actor, query)),
    };
    if (query.type && (DRAWING_TYPES as readonly string[]).includes(query.type)) base.type = query.type;
    if (query.q?.trim()) base.name = { $regex: escapeRegex(query.q.trim()), $options: 'i' };
    if (approvedOnly) base.latestApprovedVersionNumber = { $gte: 1 };

    const filter = { ...base };
    if (!approvedOnly && query.status && (DRAWING_STATUSES as readonly string[]).includes(query.status)) {
      filter.status = query.status;
    }
    if (approvedOnly && query.status && query.status !== 'approved') {
      return {
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        total: 0,
        pageCount: 1,
        counts: { pending_approval: 0, revision_requested: 0, approved: 0 },
      };
    }

    const [page, counts] = await Promise.all([
      paginate(
        this.populateList(DrawingModel.find(filter).sort({ updatedAt: -1 })).lean(),
        filter,
        { page: query.page, pageSize: query.pageSize },
      ),
      countBy(DrawingModel, base, 'status', approvedOnly ? ['approved'] : DRAWING_STATUSES),
    ]);

    return {
      ...page,
      items: (page.items as unknown as DrawingRow[]).map((row) => this.toSummary(row, approvedOnly)),
      counts: approvedOnly
        ? { pending_approval: 0, revision_requested: 0, approved: counts.approved ?? page.total }
        : counts,
    };
  }

  async getById(actor: TenantContext, drawingId: string) {
    const { drawing, approvedOnly } = await this.loadView(actor, drawingId);
    return this.toDetail(drawing, approvedOnly);
  }

  async create(
    actor: TenantContext,
    anchor: { projectId?: string; contractId?: string },
    fields: { type: string; name: string; dueDate?: string; note?: string },
    file: { buffer: Buffer; type: string; name: string },
  ) {
    this.permissionResolver.requirePermission(actor, 'drawings.upload');
    const type = z.enum(DRAWING_TYPES).parse(fields.type);
    const name = z.string().trim().min(1).max(160).parse(fields.name);
    const note = fields.note?.trim() ? z.string().trim().max(2000).parse(fields.note.trim()) : undefined;
    const dueDate = parseDay(fields.dueDate);

    const { project, contract, uploadedFromContract } = await this.resolveCreateAnchor(actor, anchor);
    if (!project && !contract) {
      throw AppError.badRequest('Link the upload to a contract or a project');
    }

    const stored = await this.fileService.store(actor, 'drawing', file.type, file.name, file.buffer);
    try {
      const now = new Date();
      const clientSuppliedOnContract = uploadedFromContract;
      const versionStatus: DrawingStatus = clientSuppliedOnContract ? 'approved' : 'pending_approval';
      const created = await DrawingModel.create({
        organizationId: actor.organizationId,
        projectId: project?._id,
        contractId: contract?._id,
        clientId: project ? this.clientId(project) : this.clientId(contract!),
        locationId: (project ?? contract)!.locationId,
        type,
        name,
        dueDate: clientSuppliedOnContract ? undefined : dueDate,
        status: versionStatus,
        currentVersionNumber: 1,
        latestApprovedVersionNumber: clientSuppliedOnContract ? 1 : undefined,
        lastApprovedAt: clientSuppliedOnContract ? now : undefined,
        versions: [
          {
            number: 1,
            fileId: stored._id,
            fileName: stored.originalName,
            contentType: stored.contentType,
            note,
            status: versionStatus,
            uploadedByUserId: actor.userId,
            uploadedAt: now,
            ...(clientSuppliedOnContract
              ? {
                  decidedByUserId: actor.userId,
                  decidedAt: now,
                }
              : {}),
          },
        ],
        comments: [],
        createdByUserId: actor.userId,
      });
      const mailContext = this.mailContextFromAnchor(project, contract);
      await this.auditService.record({
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        action: 'drawings.upload',
        resourceType: 'drawing',
        resourceId: String(created._id),
        summary: `Uploaded ${name} v1 on ${mailContext.label}`,
        metadata: {
          projectId: project ? String(project._id) : undefined,
          contractId: contract ? String(contract._id) : undefined,
          version: 1,
        },
      });
      if (!clientSuppliedOnContract) {
        await this.mailUploaded(actor, mailContext, name, 1);
      }
      return this.getById(actor, String(created._id));
    } catch (error) {
      await this.fileService.discard(actor, String(stored._id));
      throw error;
    }
  }

  async addVersion(
    actor: TenantContext,
    drawingId: string,
    note: string,
    file: { buffer: Buffer; type: string; name: string },
  ) {
    this.permissionResolver.requirePermission(actor, 'drawings.upload');
    const change = z.string().trim().min(1).max(2000).parse(note);
    const drawing = await this.loadOwned(actor, drawingId);
    const mailContext = await this.mailContextForDrawing(actor, drawing);
    const nextNumber = (drawing.currentVersionNumber ?? drawing.versions.length) + 1;
    const stored = await this.fileService.store(actor, 'drawing', file.type, file.name, file.buffer);
    const now = new Date();
    drawing.versions.push({
      number: nextNumber,
      fileId: stored._id,
      fileName: stored.originalName,
      contentType: stored.contentType,
      note: change,
      status: 'pending_approval',
      uploadedByUserId: new Types.ObjectId(actor.userId),
      uploadedAt: now,
    } as never);
    drawing.status = 'pending_approval';
    drawing.currentVersionNumber = nextNumber;
    drawing.markModified('versions');
    try {
      await drawing.save();
    } catch (error) {
      await this.fileService.discard(actor, String(stored._id));
      throw error;
    }
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'drawings.version',
      resourceType: 'drawing',
      resourceId: String(drawing._id),
      summary: `Uploaded ${drawing.name} v${nextNumber} on ${mailContext.label}`,
      metadata: {
        projectId: mailContext.projectId,
        version: nextNumber,
      },
    });
    await this.mailUploaded(actor, mailContext, drawing.name, nextNumber);
    return this.getById(actor, String(drawing._id));
  }

  async approve(actor: TenantContext, drawingId: string) {
    this.permissionResolver.requirePermission(actor, 'drawings.approve');
    const drawing = await this.loadOwned(actor, drawingId);
    const mailContext = await this.mailContextForDrawing(actor, drawing);
    const latest = this.latest(drawing);
    if (latest.status !== 'pending_approval') {
      throw AppError.badRequest('Only a drawing that is pending approval can be approved');
    }
    const now = new Date();
    latest.status = 'approved';
    latest.decidedByUserId = new Types.ObjectId(actor.userId) as never;
    latest.decidedAt = now;
    drawing.status = 'approved';
    drawing.latestApprovedVersionNumber = latest.number;
    drawing.lastApprovedAt = now;
    drawing.markModified('versions');
    await drawing.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'drawings.approve',
      resourceType: 'drawing',
      resourceId: String(drawing._id),
      summary: `Approved ${drawing.name} v${latest.number} on ${mailContext.label}`,
      metadata: { projectId: mailContext.projectId, version: latest.number },
    });
    await this.mailDecision(actor, mailContext, drawing.name, latest.number, 'staff-drawing-approved', latest);
    return this.getById(actor, String(drawing._id));
  }

  async requestRevision(actor: TenantContext, drawingId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'drawings.approve');
    const input = revisionSchema.parse(raw);
    const drawing = await this.loadOwned(actor, drawingId);
    const mailContext = await this.mailContextForDrawing(actor, drawing);
    const latest = this.latest(drawing);
    if (latest.status !== 'pending_approval') {
      throw AppError.badRequest('Only a drawing that is pending approval can be sent back');
    }
    const now = new Date();
    latest.status = 'revision_requested';
    latest.revisionRemark = input.remark;
    latest.decidedByUserId = new Types.ObjectId(actor.userId) as never;
    latest.decidedAt = now;
    drawing.status = 'revision_requested';
    drawing.markModified('versions');
    await drawing.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'drawings.revision',
      resourceType: 'drawing',
      resourceId: String(drawing._id),
      summary: `Requested a revision of ${drawing.name} v${latest.number} on ${mailContext.label}`,
      metadata: { projectId: mailContext.projectId, version: latest.number },
    });
    await this.mailDecision(
      actor,
      mailContext,
      drawing.name,
      latest.number,
      'staff-drawing-revision',
      latest,
      input.remark,
    );
    return this.getById(actor, String(drawing._id));
  }

  async update(actor: TenantContext, drawingId: string, raw: unknown) {
    const canEdit =
      this.permissionResolver.hasPermission(actor, 'drawings.upload') ||
      this.permissionResolver.hasPermission(actor, 'drawings.approve');
    if (!canEdit) throw AppError.forbidden('Missing permission: drawings.upload');
    const input = patchDrawingSchema.parse(raw);
    const drawing = await this.loadOwned(actor, drawingId);
    if (input.name !== undefined) drawing.name = input.name;
    if (input.type !== undefined) drawing.type = input.type;
    if (input.dueDate !== undefined) {
      drawing.set('dueDate', parseDay(input.dueDate) ?? null);
    }
    await drawing.save();
    return this.getById(actor, String(drawing._id));
  }

  async addComment(actor: TenantContext, drawingId: string, raw: unknown) {
    if (!canCommentOnDrawings(actor, this.permissionResolver)) {
      throw AppError.forbidden('Missing permission: drawings.upload');
    }
    const input = commentSchema.parse(raw);
    const drawing = await this.loadOwned(actor, drawingId);
    const version = drawing.versions.find((item) => item.number === input.versionNumber);
    if (!version) throw AppError.badRequest('That version cannot be commented on');
    if (seesApprovedDrawingsOnly(actor, this.permissionResolver) && version.status !== 'approved') {
      throw AppError.badRequest('That version cannot be commented on');
    }
    drawing.comments = drawing.comments ?? [];
    drawing.comments.push({
      versionNumber: input.versionNumber,
      body: input.body,
      authorUserId: new Types.ObjectId(actor.userId),
    } as never);
    drawing.markModified('comments');
    await drawing.save();
    return this.getById(actor, String(drawing._id));
  }

  async dashboard(actor: TenantContext) {
    this.permissionResolver.requirePermission(actor, 'drawings.view');
    const reviewer = this.permissionResolver.hasPermission(actor, 'drawings.approve');
    const projects = await this.accessibleProjectDocs(actor);
    const projectIds = projects.map((project) => project._id);
    const drawings = (await this.populateDrawing(
      DrawingModel.find({
        organizationId: actor.organizationId,
        deletedAt: null,
        projectId: { $in: projectIds },
      }).sort({ updatedAt: -1 }),
    ).lean()) as unknown as DrawingRow[];

    const monthStart = utcMonthStart();
    const approvedThisMonth = drawings.filter(
      (row) => row.lastApprovedAt && new Date(row.lastApprovedAt).getTime() >= monthStart.getTime(),
    ).length;
    const pending = drawings.filter((row) => row.status === 'pending_approval');
    const revisions = drawings.filter((row) => row.status === 'revision_requested');
    const overdue = drawings.filter((row) => isOverdue(row.dueDate, row.status));
    const actionRows = (reviewer ? pending : revisions).slice(0, 20).map((row) => this.toSummary(row, false));
    const dueDates = drawings
      .filter((row) => row.dueDate && row.status !== 'approved')
      .sort((a, b) => new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime())
      .slice(0, 20)
      .map((row) => ({
        ...this.toSummary(row, false),
        overdue: isOverdue(row.dueDate, row.status),
      }));

    return {
      role: reviewer ? ('reviewer' as const) : ('designer' as const),
      cards: reviewer
        ? {
            pending: pending.length,
            revisions: revisions.length,
            approvedThisMonth,
            overdue: overdue.length,
          }
        : {
            assignedProjects: projects.length,
            needsAction: revisions.length,
            waiting: pending.length,
            approvedThisMonth,
          },
      needsAction: actionRows,
      projects: reviewer ? undefined : this.projectRows(projects, drawings),
      workload: reviewer ? this.workloadRows(projects, drawings) : undefined,
      dueDates,
      activity: this.activityRows(drawings),
    };
  }

  private populateList<T extends { populate(path: string | object, select?: string): T }>(query: T) {
    return query
      .populate({
        path: 'projectId',
        select: 'projectNumber title clientId',
        populate: { path: 'clientId', select: 'name' },
      })
      .populate({
        path: 'contractId',
        select: 'contractNumber title clientId',
        populate: { path: 'clientId', select: 'name' },
      });
  }

  private populateDrawing<T extends { populate(path: string | object, select?: string): T }>(query: T) {
    return query
      .populate({
        path: 'projectId',
        select: 'projectNumber title clientId',
        populate: { path: 'clientId', select: 'name' },
      })
      .populate({
        path: 'contractId',
        select: 'contractNumber title clientId',
        populate: { path: 'clientId', select: 'name' },
      })
      .populate('versions.uploadedByUserId', 'firstName lastName')
      .populate('versions.decidedByUserId', 'firstName lastName')
      .populate('comments.authorUserId', 'firstName lastName');
  }

  private async accessibleProjectDocs(actor: TenantContext) {
    return ProjectModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
      ...drawingProjectFilter(actor),
    })
      .select(
        'projectNumber title clientId locationId projectManagerUserId designerUserIds fieldStaffUserIds createdByUserId services.stages.assignedUserIds',
      )
      .populate('clientId', 'name')
      .populate('designerUserIds', 'firstName lastName')
      .lean();
  }

  private async accessibleProjectIds(actor: TenantContext) {
    const projects = await ProjectModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
      ...drawingProjectFilter(actor),
    })
      .select('_id')
      .lean();
    return projects.map((project) => project._id);
  }

  private mailContextFromAnchor(project?: StoredProject, contract?: StoredContract): DesignMailContext {
    if (project) {
      return {
        locationId: project.locationId,
        clientId: project.clientId,
        projectId: String(project._id),
        label: project.projectNumber || project.title || 'Project',
        designerUserIds: project.designerUserIds,
        projectManagerUserId: project.projectManagerUserId,
      };
    }
    return {
      locationId: contract!.locationId,
      clientId: contract!.clientId,
      label: contract!.contractNumber || contract!.title || 'Contract',
    };
  }

  private async mailContextForDrawing(
    actor: TenantContext,
    drawing: { projectId?: Types.ObjectId | null; contractId?: Types.ObjectId | null },
  ) {
    if (drawing.projectId) {
      const project = await this.loadProject(actor, String(drawing.projectId));
      return this.mailContextFromAnchor(project, undefined);
    }
    if (drawing.contractId) {
      const contract = await this.loadContract(actor, String(drawing.contractId), 'view');
      return this.mailContextFromAnchor(undefined, contract);
    }
    throw AppError.notFound('Design not found');
  }

  private async drawingListAnchorFilter(
    actor: TenantContext,
    query: { projectId?: string; contractId?: string },
  ) {
    if (query.contractId) {
      const contract = await this.loadContract(actor, query.contractId, 'view');
      const projects = await ProjectModel.find({
        organizationId: actor.organizationId,
        contractId: contract._id,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      const or: Record<string, unknown>[] = [{ contractId: contract._id }];
      const ids = projects.map((row) => row._id);
      if (ids.length > 0) or.push({ projectId: { $in: ids } });
      return { $or: or };
    }
    if (query.projectId) {
      const project = await this.loadProject(actor, query.projectId);
      const contractId = await ProjectModel.findById(project._id).select('contractId').lean();
      const or: Record<string, unknown>[] = [{ projectId: project._id }];
      if (contractId?.contractId) or.push({ contractId: contractId.contractId });
      return { $or: or };
    }
    const projectIds = await this.accessibleProjectIds(actor);
    return { projectId: { $in: projectIds } };
  }

  private async syncDrawingLinksForScope(
    actor: TenantContext,
    query: { projectId?: string; contractId?: string },
  ) {
    if (query.contractId) {
      const contract = await ContractModel.findOne({
        _id: toObjectId(query.contractId, 'contractId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (!contract) return;
      const project = await ProjectModel.findOne({
        organizationId: actor.organizationId,
        contractId: contract._id,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (!project) return;
      await DrawingModel.updateMany(
        {
          organizationId: actor.organizationId,
          contractId: contract._id,
          projectId: null,
          deletedAt: null,
        },
        { $set: { projectId: project._id } },
      );
      return;
    }
    if (query.projectId) {
      const project = await ProjectModel.findOne({
        _id: toObjectId(query.projectId, 'projectId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      })
        .select('contractId')
        .lean();
      if (!project?.contractId) return;
      await DrawingModel.updateMany(
        {
          organizationId: actor.organizationId,
          projectId: project._id,
          contractId: null,
          deletedAt: null,
        },
        { $set: { contractId: project.contractId } },
      );
    }
  }

  private async resolveCreateAnchor(
    actor: TenantContext,
    anchor: { projectId?: string; contractId?: string },
  ) {
    const uploadedFromContract = Boolean(anchor.contractId?.trim());
    const uploadedFromProject = Boolean(anchor.projectId?.trim());
    if (!uploadedFromContract && !uploadedFromProject) {
      throw AppError.badRequest('Link the upload to a contract or a project');
    }

    let project: StoredProject | undefined;
    let contract: StoredContract | undefined;

    if (uploadedFromProject) {
      project = await this.loadProject(actor, anchor.projectId!);
    }
    if (uploadedFromContract) {
      contract = await this.loadContract(actor, anchor.contractId!, 'upload');
    } else if (project) {
      const link = await ProjectModel.findById(project._id).select('contractId').lean();
      if (link?.contractId) {
        contract = await this.loadContract(actor, String(link.contractId), 'upload');
      }
    }

    if (contract && !project) {
      const linked = await ProjectModel.findOne({
        organizationId: actor.organizationId,
        contractId: contract._id,
        deletedAt: null,
      })
        .populate('clientId', 'name')
        .lean();
      if (linked) {
        assertDrawingProject(actor, linked, this.permissionResolver);
        project = linked as unknown as StoredProject;
      }
    }

    if (project && contract) {
      const link = await ProjectModel.findById(project._id).select('contractId').lean();
      if (link?.contractId && String(link.contractId) !== String(contract._id)) {
        throw AppError.badRequest('Project does not belong to that contract');
      }
    }

    return { project, contract, uploadedFromContract };
  }

  private async loadContract(actor: TenantContext, contractId: string, mode: 'view' | 'upload') {
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name')
      .lean();
    if (!contract) throw AppError.notFound('Contract not found');
    assertContractDesignAccess(actor, contract, this.permissionResolver, mode);
    return contract as unknown as StoredContract;
  }

  private async loadProject(actor: TenantContext, projectId: string) {
    const project = await ProjectModel.findOne({
      _id: toObjectId(projectId, 'projectId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name')
      .lean();
    if (!project) throw AppError.notFound('Project not found');
    assertDrawingProject(actor, project, this.permissionResolver);
    return project as unknown as StoredProject;
  }

  private async loadOwned(actor: TenantContext, drawingId: string) {
    if (!Types.ObjectId.isValid(drawingId)) throw AppError.badRequest('Invalid drawing');
    const drawing = await DrawingModel.findOne({
      _id: drawingId,
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!drawing) throw AppError.notFound('Drawing not found');
    await this.mailContextForDrawing(actor, drawing);
    return drawing;
  }

  private async loadView(actor: TenantContext, drawingId: string) {
    this.permissionResolver.requirePermission(actor, 'drawings.view');
    const approvedOnly = seesApprovedDrawingsOnly(actor, this.permissionResolver);
    if (!Types.ObjectId.isValid(drawingId)) throw AppError.badRequest('Invalid drawing');
    const drawing = (await this.populateDrawing(
      DrawingModel.findOne({
        _id: drawingId,
        organizationId: actor.organizationId,
        deletedAt: null,
      }),
    ).lean()) as unknown as DrawingRow | null;
    if (!drawing) throw AppError.notFound('Drawing not found');
    const drawingDoc = await DrawingModel.findById(drawing._id).select('projectId contractId').lean();
    if (!drawingDoc) throw AppError.notFound('Drawing not found');
    await this.mailContextForDrawing(actor, drawingDoc);
    if (approvedOnly && !drawing.versions.some((version) => version.status === 'approved')) {
      throw AppError.notFound('Drawing not found');
    }
    return { drawing, approvedOnly };
  }

  private latest(drawing: { versions: Array<{ number: number; status: string }> }) {
    const latest = [...drawing.versions].sort((a, b) => b.number - a.number)[0];
    if (!latest) throw AppError.badRequest('This drawing has no version');
    return latest as VersionRow & { status: DrawingStatus };
  }

  private visibleVersions(drawing: { versions: VersionRow[] }, approvedOnly: boolean) {
    const versions = approvedOnly ? drawing.versions.filter((version) => version.status === 'approved') : drawing.versions;
    return [...versions].sort((a, b) => b.number - a.number);
  }

  private clientId(project: StoredProject | StoredContract) {
    if (project.clientId && typeof project.clientId === 'object' && '_id' in project.clientId && project.clientId._id) {
      return project.clientId._id;
    }
    return project.clientId as Types.ObjectId;
  }

  private toSummary(row: DrawingRow, approvedOnly: boolean) {
    const versions = this.visibleVersions(row, approvedOnly);
    const current = versions[0];
    const project = projectOf(row);
    const contract =
      row.contractId && typeof row.contractId === 'object' && '_id' in row.contractId
        ? (row.contractId as PopProject & { contractNumber?: string })
        : null;
    const status: DrawingStatus = approvedOnly ? 'approved' : row.status;
    const remark =
      !approvedOnly && row.status === 'revision_requested' ? current?.revisionRemark?.trim() || undefined : undefined;
    return {
      _id: String(row._id),
      name: row.name,
      type: row.type,
      status,
      dueDate: dayString(row.dueDate),
      overdue: isOverdue(row.dueDate, status),
      contractId: contract ? String(contract._id) : row.contractId ? String(row.contractId) : undefined,
      contractNumber: contract && 'contractNumber' in contract ? String(contract.contractNumber ?? '') : '',
      projectId: project ? String(project._id) : row.projectId ? String(row.projectId) : '',
      projectNumber: project?.projectNumber ?? '',
      projectTitle: project?.title ?? (contract?.title ?? ''),
      clientName: clientNameOf(project?.clientId ?? contract?.clientId),
      currentVersionNumber: current?.number ?? row.currentVersionNumber,
      contentType: current?.contentType ?? '',
      fileId: current ? String(current.fileId) : '',
      fileName: current?.fileName ?? '',
      revisionRemark: remark,
      updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : undefined,
      uploadedBy: current ? userDto(current.uploadedByUserId) : undefined,
      uploadedAt: current?.uploadedAt ? new Date(current.uploadedAt).toISOString() : undefined,
    };
  }

  private toDetail(drawing: { versions: VersionRow[]; comments?: CommentRow[] } & DrawingRow, approvedOnly: boolean) {
    const versions = this.visibleVersions(drawing, approvedOnly);
    const visibleNumbers = new Set(versions.map((version) => version.number));
    const summary = this.toSummary(drawing, approvedOnly);
    return {
      ...summary,
      latestApprovedVersionNumber: drawing.latestApprovedVersionNumber,
      versions: versions.map((version) => ({
        number: version.number,
        fileId: String(version.fileId),
        fileName: version.fileName,
        contentType: version.contentType,
        note: version.note?.trim() || undefined,
        status:
          !approvedOnly &&
          version.number < drawing.currentVersionNumber &&
          version.status === 'pending_approval'
            ? 'replaced'
            : version.status,
        uploadedBy: userDto(version.uploadedByUserId),
        uploadedAt: new Date(version.uploadedAt).toISOString(),
        decidedBy: version.decidedByUserId ? userDto(version.decidedByUserId) : undefined,
        decidedAt: version.decidedAt ? new Date(version.decidedAt).toISOString() : undefined,
        revisionRemark: version.revisionRemark?.trim() || undefined,
      })),
      comments: (drawing.comments ?? [])
        .filter((comment) => visibleNumbers.has(comment.versionNumber))
        .map((comment) => ({
          _id: String(comment._id),
          versionNumber: comment.versionNumber,
          body: comment.body,
          author: userDto(comment.authorUserId),
          createdAt: comment.createdAt ? new Date(comment.createdAt).toISOString() : undefined,
        })),
    };
  }

  private projectRows(projects: Array<Record<string, unknown>>, drawings: DrawingRow[]) {
    return projects.map((project) => {
      const id = String(project._id);
      const rows = drawings.filter((row) => {
        const projectId =
          row.projectId && typeof row.projectId === 'object' ? String(row.projectId._id) : String(row.projectId);
        return projectId === id;
      });
      const client = project.clientId as { name?: string } | undefined;
      return {
        projectId: id,
        projectNumber: String(project.projectNumber ?? ''),
        title: String(project.title ?? ''),
        clientName: client?.name?.trim() || 'Client',
        drawings: rows.length,
        pending: rows.filter((row) => row.status === 'pending_approval').length,
        approved: rows.filter((row) => row.status === 'approved').length,
      };
    });
  }

  private workloadRows(projects: Array<Record<string, unknown>>, drawings: DrawingRow[]) {
    const byUser = new Map<string, { userId: string; name: string; projectIds: Set<string> }>();
    for (const project of projects) {
      const designers = (project.designerUserIds ?? []) as Array<Types.ObjectId | PopUser>;
      for (const designer of designers) {
        const user = userDto(designer as Types.ObjectId | PopUser);
        if (!user._id) continue;
        const current = byUser.get(user._id) ?? {
          userId: user._id,
          name: userName(designer as PopUser),
          projectIds: new Set<string>(),
        };
        current.projectIds.add(String(project._id));
        byUser.set(user._id, current);
      }
    }
    return [...byUser.values()]
      .map((person) => {
        const rows = drawings.filter((row) => {
          const projectId =
            row.projectId && typeof row.projectId === 'object' ? String(row.projectId._id) : String(row.projectId);
          return person.projectIds.has(projectId);
        });
        return {
          userId: person.userId,
          name: person.name,
          open: rows.filter((row) => row.status !== 'approved').length,
          pending: rows.filter((row) => row.status === 'pending_approval').length,
          revisions: rows.filter((row) => row.status === 'revision_requested').length,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private activityRows(drawings: DrawingRow[]) {
    const events: Array<{
      id: string;
      kind: 'upload' | 'approve' | 'revision' | 'comment';
      userName: string;
      at: string;
      drawingName: string;
      projectName: string;
      text?: string;
    }> = [];
    for (const drawing of drawings) {
      const project = projectOf(drawing);
      const projectName = project?.title || project?.projectNumber || 'Project';
      for (const version of drawing.versions ?? []) {
        events.push({
          id: `${drawing._id}-v${version.number}-upload`,
          kind: 'upload',
          userName: userName(version.uploadedByUserId),
          at: new Date(version.uploadedAt).toISOString(),
          drawingName: `${drawing.name} v${version.number}`,
          projectName,
          text: version.note?.trim() || undefined,
        });
        if (version.decidedAt && version.status === 'approved') {
          events.push({
            id: `${drawing._id}-v${version.number}-approve`,
            kind: 'approve',
            userName: userName(version.decidedByUserId),
            at: new Date(version.decidedAt).toISOString(),
            drawingName: `${drawing.name} v${version.number}`,
            projectName,
          });
        }
        if (version.decidedAt && version.status === 'revision_requested') {
          events.push({
            id: `${drawing._id}-v${version.number}-revision`,
            kind: 'revision',
            userName: userName(version.decidedByUserId),
            at: new Date(version.decidedAt).toISOString(),
            drawingName: `${drawing.name} v${version.number}`,
            projectName,
            text: version.revisionRemark?.trim() || undefined,
          });
        }
      }
      for (const comment of drawing.comments ?? []) {
        if (!comment.createdAt) continue;
        events.push({
          id: `${drawing._id}-c${comment._id}`,
          kind: 'comment',
          userName: userName(comment.authorUserId),
          at: new Date(comment.createdAt).toISOString(),
          drawingName: `${drawing.name} v${comment.versionNumber}`,
          projectName,
          text: comment.body,
        });
      }
    }
    return events
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 8);
  }

  private async mailUploaded(actor: TenantContext, context: DesignMailContext, name: string, version: number) {
    const ids = new Set<string>();
    if (context.projectManagerUserId) ids.add(String(context.projectManagerUserId));
    for (const userId of await this.designManagerIds(actor.organizationId, String(context.locationId))) {
      ids.add(userId);
    }
    ids.delete(actor.userId);
    await this.sendMail(actor, context, 'staff-drawing-uploaded', `${name} v${version}`, [...ids]);
  }

  private async mailDecision(
    actor: TenantContext,
    context: DesignMailContext,
    name: string,
    version: number,
    templateKey: string,
    latest: VersionRow,
    remark?: string,
  ) {
    const designers = (context.designerUserIds ?? []).map((id) => String(id));
    const uploaded = latest.uploadedByUserId ? userDto(latest.uploadedByUserId)._id : '';
    const ids = (designers.length > 0 ? designers : uploaded ? [uploaded] : []).filter((id) => id !== actor.userId);
    await this.sendMail(actor, context, templateKey, `${name} v${version}`, ids, remark);
  }

  private async sendMail(
    actor: TenantContext,
    context: DesignMailContext,
    templateKey: string,
    stageName: string,
    userIds: string[],
    remark?: string,
  ) {
    if (userIds.length === 0) {
      try {
        await this.communicationService.recordStaffWithNoRecipient({
          organizationId: actor.organizationId,
          templateKey,
          projectId: context.projectId,
          projectName: context.label,
          clientName: clientNameOf(context.clientId),
          stageName,
          status: remark || '',
          reason:
            'Nobody else is assigned to receive this. The person who took the action is not emailed.',
        });
      } catch (error) {
        console.error(`[messages] ${templateKey} skip log failed`, error);
      }
      return;
    }
    try {
      await this.communicationService.notifyStaff(templateKey, {
        organizationId: actor.organizationId,
        projectId: context.projectId,
        projectName: context.label,
        clientName: clientNameOf(context.clientId),
        stageName,
        status: remark || '',
        recipientMode: 'users',
        userIds,
      });
    } catch (error) {
      console.error(`[messages] ${templateKey} failed`, error);
    }
  }

  private async designManagerIds(organizationId: string, locationId: string) {
    const roles = await RoleModel.find({
      organizationId,
      systemKey: 'design_manager',
      deletedAt: null,
    })
      .select('_id')
      .lean();
    if (roles.length === 0) return [];
    const memberships = await MembershipModel.find({
      organizationId,
      status: 'active',
      roleIds: { $in: roles.map((role) => role._id) },
    })
      .select('userId locationIds')
      .lean();
    return memberships.flatMap((row) => {
      const locations = (row.locationIds ?? []).map(String);
      if (locations.length > 0 && !locations.includes(locationId)) return [];
      return [String(row.userId)];
    });
  }
}
