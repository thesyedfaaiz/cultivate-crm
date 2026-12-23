import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { countBy, paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { FileService } from '../../files/application/FileService.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { RoleModel, type RoleDocument } from '../../access/infrastructure/RoleModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { QuoteModel } from '../../quotes/infrastructure/QuoteModel.js';
import { mergeQuotePartners, type ServicePartnerSource } from '../domain/servicePartners.js';
import { ServiceModel } from '../../catalog/infrastructure/ServiceModel.js';
import {
  progressFromServices,
  progressFromStages,
  snapshotStages,
  stageTemplateError,
} from '../domain/serviceProgress.js';
import { applyTimelineSlip } from '../domain/timelineSlip.js';
import {
  applyStageSortSequence,
  sequenceAfterReposition,
  sequenceFromExplicitOrder,
  sortedStageIds,
  type StageInsertAfter,
} from '../domain/stageSequence.js';
import {
  assertDesignOnContract,
  assertDesignServicePresent,
  partitionDesignLines,
} from '../../quotes/domain/designWork.js';
import { ClientDocumentModel } from '../../clients/infrastructure/ClientDocumentModel.js';
import { DrawingModel } from '../../drawings/infrastructure/DrawingModel.js';
import {
  PROJECT_JOURNAL_NOTE_BODY_MAX,
  PROJECT_JOURNAL_NOTE_MAX_COUNT,
} from '../domain/projectJournalNotes.js';
import { CommunicationService } from '../../communications/application/CommunicationService.js';
import { buildStageDoneNotifyOptions as buildStageDoneEmailMedia } from '../../files/application/stageEmailMedia.js';
import {
  PROJECT_STATUSES,
  ProjectModel,
  PUNCH_STATUSES,
  STAGE_STATUSES,
} from '../infrastructure/ProjectModel.js';

const STARTABLE_CONTRACT_STATUSES = new Set(['signed', 'active']);

const objectIdString = z.string().min(1);

export const createFromContractSchema = z.object({
  contractId: objectIdString,
  title: z.string().min(1).max(200).optional(),
  projectManagerUserId: objectIdString.optional().or(z.literal('')),
  startDate: z.string().optional(),
  targetCompletionDate: z.string().optional(),
  journalNotes: z
    .array(
      z.object({
        _id: objectIdString.optional(),
        body: z.string().trim().min(1).max(PROJECT_JOURNAL_NOTE_BODY_MAX),
        noteDate: z.string().min(1),
      }),
    )
    .max(PROJECT_JOURNAL_NOTE_MAX_COUNT)
    .optional(),
  recurringBilling: z
    .object({
      enabled: z.boolean().optional(),
      startDate: z.string().optional(),
      months: z.number().int().min(1).max(120).optional(),
      amount: z.number().min(0).optional(),
      scope: z.string().max(2000).optional(),
    })
    .optional(),
  warranty: z
    .object({
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      terms: z.string().max(2000).optional(),
    })
    .optional(),
});

export const updateProjectSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  status: z.enum(['active', 'on_hold']).optional(),
  projectManagerUserId: objectIdString.nullable().optional().or(z.literal('')),
  fieldStaffUserIds: z.array(objectIdString).optional(),
  designerUserIds: z.array(objectIdString).optional(),
  startDate: z.string().nullable().optional(),
  targetCompletionDate: z.string().nullable().optional(),
  journalNotes: z
    .array(
      z.object({
        _id: objectIdString.optional(),
        body: z.string().trim().min(1).max(PROJECT_JOURNAL_NOTE_BODY_MAX),
        noteDate: z.string().min(1),
      }),
    )
    .max(PROJECT_JOURNAL_NOTE_MAX_COUNT)
    .optional(),
  recurringBilling: z
    .object({
      enabled: z.boolean().optional(),
      startDate: z.string().nullable().optional(),
      months: z.number().int().min(1).max(120).nullable().optional(),
      amount: z.number().min(0).nullable().optional(),
      scope: z.string().max(2000).nullable().optional(),
    })
    .optional(),
  warranty: z
    .object({
      startDate: z.string().nullable().optional(),
      endDate: z.string().nullable().optional(),
      terms: z.string().max(2000).nullable().optional(),
    })
    .optional(),
});

const stageInsertAfterSchema = z.union([z.literal('start'), z.literal('end'), objectIdString]);

export const updateStageSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  weight: z.number().int().min(1).max(100).optional(),
  status: z.enum(STAGE_STATUSES).optional(),
  dueDate: z.string().nullable().optional(),
  assignedUserIds: z.array(objectIdString).optional(),
  notes: z.string().max(2000).optional(),
  /** Optional stage photo/video fileIds to include on the stage-done client email. */
  notifyMediaFileIds: z.array(objectIdString).max(20).optional(),
  /** Move this stage in the execution sequence (weights unchanged). */
  afterStageId: stageInsertAfterSchema.optional(),
});

export const reorderStagesSchema = z.object({
  stageIds: z.array(objectIdString).min(1).max(30),
});

export const addStageSchema = z.object({
  name: z.string().min(1).max(120),
  weight: z.number().int().min(1).max(100).optional(),
  status: z.enum(STAGE_STATUSES).optional(),
  dueDate: z.string().nullable().optional(),
  assignedUserIds: z.array(objectIdString).optional(),
  notes: z.string().max(2000).optional(),
  /** Omit or undefined = end. `start` = first; otherwise insert after this stage id. */
  afterStageId: stageInsertAfterSchema.optional(),
});

export const updateServiceActualCostSchema = z.object({
  actualCost: z.number().min(0).finite(),
});

function serviceStagesComplete(
  service: { stages?: Array<{ status?: string }> },
): boolean {
  const stages = service.stages ?? [];
  if (stages.length === 0) return false;
  return stages.every((stage) => stage.status === 'done');
}

export const createPunchItemSchema = z.object({
  description: z.string().min(1).max(500),
  assignedToUserId: objectIdString.optional().or(z.literal('')),
});

export const updatePunchItemSchema = z.object({
  description: z.string().min(1).max(500).optional(),
  status: z.enum(PUNCH_STATUSES).optional(),
  assignedToUserId: objectIdString.nullable().optional().or(z.literal('')),
});

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function parseDate(value?: string | null) {
  if (value == null || value === '') return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw AppError.badRequest('Invalid date');
  return date;
}

function parseNoteDate(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (!match) throw AppError.badRequest('Invalid note date');
  return new Date(`${match[1]}T12:00:00.000Z`);
}

function optionalUserId(value?: string | null) {
  if (value == null || value === '') return undefined;
  return toObjectId(value, 'userId');
}

function projectAssignedUserIds(project: {
  projectManagerUserId?: Types.ObjectId | null;
  fieldStaffUserIds?: Types.ObjectId[] | null;
  designerUserIds?: Types.ObjectId[] | null;
  createdByUserId?: Types.ObjectId | null;
  services?: Array<{ stages?: Array<{ assignedUserIds?: Types.ObjectId[] | null }> }> | null;
}) {
  const stageAssignees = (project.services ?? []).flatMap((service) =>
    (service.stages ?? []).flatMap((stage) => stage.assignedUserIds ?? []),
  );
  return [
    project.projectManagerUserId,
    project.createdByUserId,
    ...(project.fieldStaffUserIds ?? []),
    ...(project.designerUserIds ?? []),
    ...stageAssignees,
  ]
    .filter(Boolean)
    .map((id) => String(id));
}

export class ProjectService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly fileService: FileService,
    private readonly communicationService: CommunicationService,
  ) {}

  private async notifyClientSafe(
    templateKey: string,
    context: Parameters<CommunicationService['notifyClient']>[1],
    options?: Parameters<CommunicationService['notifyClient']>[2],
  ) {
    try {
      await this.communicationService.notifyClient(templateKey, context, options);
    } catch (error) {
      console.error(`[messages] ${templateKey} failed`, error);
    }
  }

  private locationFilter(actor: TenantContext, permissionKey: string, requestedLocationId?: string) {
    const grant = actor.permissions.get(permissionKey);
    if (!grant) throw AppError.forbidden(`Missing permission: ${permissionKey}`);

    if (grant.scope === 'organization') {
      return requestedLocationId
        ? { locationId: toObjectId(requestedLocationId, 'locationId') }
        : {};
    }

    if (grant.scope === 'location') {
      if (actor.locationIds.length === 0) {
        return requestedLocationId
          ? { locationId: toObjectId(requestedLocationId, 'locationId') }
          : {};
      }
      if (requestedLocationId) {
        if (!actor.locationIds.includes(requestedLocationId)) {
          throw AppError.forbidden('Outside assigned locations');
        }
        return { locationId: toObjectId(requestedLocationId, 'locationId') };
      }
      return {
        locationId: { $in: actor.locationIds.map((id) => toObjectId(id, 'locationId')) },
      };
    }

    const userId = toObjectId(actor.userId, 'userId');
    return {
      $or: [
        { projectManagerUserId: userId },
        { fieldStaffUserIds: userId },
        { designerUserIds: userId },
        { createdByUserId: userId },
        { 'services.stages.assignedUserIds': userId },
      ],
    };
  }

  private assertProjectAccess(
    actor: TenantContext,
    permissionKey: string,
    project: {
      locationId: Types.ObjectId | { _id?: Types.ObjectId };
      projectManagerUserId?: Types.ObjectId | null;
      fieldStaffUserIds?: Types.ObjectId[] | null;
      designerUserIds?: Types.ObjectId[] | null;
      createdByUserId?: Types.ObjectId | null;
    },
  ) {
    const locationId =
      typeof project.locationId === 'object' && project.locationId && '_id' in project.locationId
        ? String(project.locationId._id ?? project.locationId)
        : String(project.locationId);

    this.permissionResolver.assertResourceAccess(actor, permissionKey, {
      locationId,
      assignedUserIds: projectAssignedUserIds(project),
    });
  }

  private async nextProjectNumber(organizationId: string) {
    const year = new Date().getFullYear();
    const prefix = `P-${year}-`;
    const latest = await ProjectModel.findOne({
      organizationId,
      projectNumber: { $regex: `^${prefix}` },
    })
      .sort({ projectNumber: -1 })
      .select('projectNumber')
      .lean();
    const next = latest?.projectNumber
      ? Number(String(latest.projectNumber).split('-').pop()) + 1
      : 1;
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  private async loadProjectDoc(actor: TenantContext, projectId: string) {
    const project = await ProjectModel.findOne({
      _id: toObjectId(projectId, 'projectId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!project) throw AppError.notFound('Project not found');
    return project;
  }

  private applyWarrantyPatch(
    project: InstanceType<typeof ProjectModel>,
    patch: z.infer<typeof updateProjectSchema>['warranty'],
  ) {
    if (patch === undefined) return;
    const current = project.warranty;
    const next = {
      startDate:
        patch.startDate !== undefined ? parseDate(patch.startDate) : current?.startDate,
      endDate: patch.endDate !== undefined ? parseDate(patch.endDate) : current?.endDate,
      terms:
        patch.terms === null || patch.terms === undefined
          ? current?.terms
          : patch.terms.trim() || undefined,
    };
    if (!next.startDate && !next.endDate && !next.terms) {
      project.warranty = undefined;
    } else {
      project.warranty = next as never;
    }
    project.markModified('warranty');
  }

  /** Apply schedule slip for active one-time projects; persist when dates move. */
  private async syncTimelineSlip(project: InstanceType<typeof ProjectModel>) {
    if (project.status !== 'active') return;
    if (project.recurringBilling?.enabled) return;
    const { changed } = applyTimelineSlip(project as never, new Date());
    if (changed) {
      project.markModified('services');
      await project.save();
    }
  }

  private async presentProject(project: InstanceType<typeof ProjectModel>) {
    await project.populate([
      { path: 'clientId', select: 'name email phone type address' },
      { path: 'locationId', select: 'name code' },
      { path: 'contractId', select: 'contractNumber title status currentValue' },
      {
        path: 'quoteId',
        select: 'quoteNumber title subtotal totalDiscount totalCost totalMargin grandTotal status workType projectTypes',
      },
      { path: 'projectManagerUserId', select: 'firstName lastName email' },
      { path: 'designerUserIds', select: 'firstName lastName email' },
      { path: 'services.stages.assignedUserIds', select: 'firstName lastName email' },
      { path: 'services.actualCostRecordedByUserId', select: 'firstName lastName email' },
      { path: 'punchList.assignedToUserId', select: 'firstName lastName email' },
    ]);
    const plain = project.toObject();
    delete (plain as { siteSupervisorUserId?: unknown }).siteSupervisorUserId;
    await this.attachServicePartners(plain);
    return plain;
  }

  /** Older projects keep the partner that was on the quote line, without a rewrite. */
  private async attachServicePartners(project: {
    services?: ServicePartnerSource[];
    quoteId?: unknown;
  }) {
    const services = project.services ?? [];
    if (services.length === 0) return;
    const quoteRef = project.quoteId;
    const quoteId =
      quoteRef && typeof quoteRef === 'object' && quoteRef !== null && '_id' in quoteRef
        ? (quoteRef as { _id: unknown })._id
        : quoteRef;
    let next = services;
    if (services.some((service) => !service.partnerId) && quoteId) {
      const quote = await QuoteModel.findById(quoteId).select('lines').lean();
      if (quote?.lines?.length) next = mergeQuotePartners(services, quote.lines);
    }
    project.services = next.map((service) => ({
      ...service,
      partnerId: service.partnerId ? String(service.partnerId) : undefined,
      partnerName: service.partnerName || undefined,
    }));
  }

  private pricingFlags(actor: TenantContext) {
    const seeCost =
      this.permissionResolver.hasPermission(actor, 'costs.view') ||
      this.permissionResolver.hasPermission(actor, 'costs.manage');
    const seePrice = (
      ['contracts.view', 'payments.view', 'financials.view', 'quotes.view'] as const
    ).some((key) => this.permissionResolver.hasPermission(actor, key));
    return { seeCost, seePrice };
  }

  /** Field roles can open a project without receiving its prices. */
  private redactPricing<T>(project: T, flags: { seeCost: boolean; seePrice: boolean }): T {
    const record = project as T & {
      budget?: number;
      recurringBilling?: { amount?: number };
      services?: Array<{ cost?: number; actualCost?: number }>;
      contractId?: { currentValue?: number } | string;
      quoteId?: {
        totalCost?: number;
        grandTotal?: number;
        subtotal?: number;
        totalDiscount?: number;
        totalMargin?: number;
      } | string;
    };
    if (!flags.seeCost) {
      record.budget = undefined;
      if (record.recurringBilling) record.recurringBilling.amount = undefined;
      for (const service of record.services ?? []) {
        service.cost = undefined;
        service.actualCost = undefined;
      }
      if (record.quoteId && typeof record.quoteId === 'object') {
        record.quoteId.totalCost = undefined;
        record.quoteId.totalMargin = undefined;
      }
    }
    if (!flags.seePrice) {
      if (record.contractId && typeof record.contractId === 'object') {
        record.contractId.currentValue = undefined;
      }
      if (record.quoteId && typeof record.quoteId === 'object') {
        record.quoteId.grandTotal = undefined;
        record.quoteId.subtotal = undefined;
        record.quoteId.totalDiscount = undefined;
        record.quoteId.totalMargin = undefined;
      }
    }
    return record;
  }

  async list(
    actor: TenantContext,
    query: {
      clientId?: string;
      contractId?: string;
      status?: string;
      workType?: string;
      q?: string;
      locationId?: string;
    } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'projects.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...this.locationFilter(actor, 'projects.view', query.locationId),
    };
    if (query.clientId) filter.clientId = toObjectId(query.clientId, 'clientId');
    if (query.contractId) filter.contractId = toObjectId(query.contractId, 'contractId');
    if (query.status) filter.status = query.status;
    if (query.workType) filter.workType = query.workType;
    if (query.q?.trim()) {
      filter.$or = [
        { title: { $regex: query.q.trim(), $options: 'i' } },
        { projectNumber: { $regex: query.q.trim(), $options: 'i' } },
      ];
    }

    const paging = { page: query.page, pageSize: query.pageSize };
    const [page, counts] = await Promise.all([
      paginate(
        ProjectModel.find(filter)
          .populate('clientId', 'name email phone type address')
          .populate('locationId', 'name code')
          .populate('contractId', 'contractNumber title status currentValue')
          .populate(
            'quoteId',
            'quoteNumber title subtotal totalDiscount totalCost totalMargin grandTotal status workType projectTypes',
          )
          .populate('projectManagerUserId', 'firstName lastName email')
          .populate('designerUserIds', 'firstName lastName email')
          .populate('services.stages.assignedUserIds', 'firstName lastName email')
          .populate('services.actualCostRecordedByUserId', 'firstName lastName email')
          .populate('punchList.assignedToUserId', 'firstName lastName email')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      countBy(ProjectModel, filter, 'status', PROJECT_STATUSES),
    ]);
    const flags = this.pricingFlags(actor);
    return {
      ...page,
      items: page.items.map((item) => {
        const redacted = this.redactPricing(item, flags);
        delete (redacted as { siteSupervisorUserId?: unknown }).siteSupervisorUserId;
        return redacted;
      }),
      counts,
    };
  }

  async getById(actor: TenantContext, projectId: string) {
    this.permissionResolver.requirePermission(actor, 'projects.view');
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'projects.view', project);
    await this.syncTimelineSlip(project);
    const presented = await this.presentProject(project);
    return this.redactPricing(presented, this.pricingFlags(actor));
  }

  async createFromContract(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'projects.manage');
    const input = createFromContractSchema.parse(raw);

    const contract = await ContractModel.findOne({
      _id: toObjectId(input.contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    if (!STARTABLE_CONTRACT_STATUSES.has(contract.status)) {
      throw AppError.badRequest('Only signed or active contracts can become projects');
    }

    this.permissionResolver.assertResourceAccess(actor, 'projects.manage', {
      locationId: String(contract.locationId),
    });

    const existing = await ProjectModel.findOne({
      organizationId: actor.organizationId,
      contractId: contract._id,
      deletedAt: null,
    }).lean();
    if (existing) throw AppError.conflict('A project already exists for this contract');

    const quote = await QuoteModel.findOne({
      _id: contract.quoteId,
      organizationId: actor.organizationId,
      deletedAt: null,
    }).lean();
    if (!quote) throw AppError.notFound('Linked quote not found');

    const budget = Number(quote.totalCost || 0);
    const workType = quote.workType;
    const projectTypes = quote.projectTypes ?? [];
    const quoteLines = (quote.lines ?? []).map((line) => ({
      serviceId: line.serviceId ? String(line.serviceId) : undefined,
      name: line.name,
      cost: Number(line.lineCost || 0),
      partnerId: line.partnerId ? String(line.partnerId) : undefined,
      partnerName: line.partnerName || undefined,
    }));
    if (quote.designAvailable === true) {
      await assertDesignOnContract(actor.organizationId, contract.clientId, contract._id);
    } else if (quote.designAvailable === false) {
      await assertDesignServicePresent(actor.organizationId, quoteLines);
    }
    const { design, rest } = await partitionDesignLines(actor.organizationId, quoteLines);
    const orderedLines = quote.designAvailable === false ? [...design, ...rest] : quoteLines;
    const catalogIds = orderedLines.map((line) => line.serviceId).filter((id): id is string => Boolean(id));
    const catalogServices = catalogIds.length
      ? await ServiceModel.find({
          organizationId: actor.organizationId,
          _id: { $in: catalogIds.map((id) => toObjectId(id, 'serviceId')) },
          deletedAt: null,
        }).lean()
      : [];
    const catalogById = new Map(catalogServices.map((service) => [String(service._id), service]));
    const services = orderedLines.map((line, index) => {
      const template = line.serviceId ? catalogById.get(line.serviceId)?.stages : undefined;
      const stages = snapshotStages(line.name, template);
      return {
        serviceId: line.serviceId ? toObjectId(line.serviceId, 'serviceId') : undefined,
        name: line.name,
        cost: line.cost,
        partnerId: line.partnerId ? toObjectId(line.partnerId, 'partnerId') : undefined,
        partnerName: line.partnerName,
        progressPercent: progressFromStages(stages),
        sortOrder: index,
        stages,
      };
    });

    const recurringEnabled = Boolean(input.recurringBilling?.enabled);
    const projectManagerUserId = await this.resolveProjectManagerForCreate(
      actor,
      input.projectManagerUserId,
    );
    const project = await ProjectModel.create({
      organizationId: actor.organizationId,
      locationId: contract.locationId,
      clientId: contract.clientId,
      contractId: contract._id,
      quoteId: contract.quoteId,
      projectNumber: await this.nextProjectNumber(actor.organizationId),
      title: input.title || contract.title,
      workType,
      projectTypes,
      status: 'active',
      budget,
      projectManagerUserId,
      fieldStaffUserIds: [],
      designerUserIds: [],
      startDate: parseDate(input.startDate) ?? contract.startDate ?? new Date(),
      targetCompletionDate: parseDate(input.targetCompletionDate) ?? contract.endDate,
      plannedTargetCompletionDate: parseDate(input.targetCompletionDate) ?? contract.endDate,
      scheduleStatus: 'on_track',
      scheduleSlipDays: 0,
      journalNotes: [],
      recurringBilling: {
        enabled: recurringEnabled,
        startDate: parseDate(input.recurringBilling?.startDate),
        months: input.recurringBilling?.months,
        amount: input.recurringBilling?.amount,
        scope: input.recurringBilling?.scope,
      },
      warranty: input.warranty
        ? {
            startDate: parseDate(input.warranty.startDate),
            endDate: parseDate(input.warranty.endDate),
            terms: input.warranty.terms?.trim() || undefined,
          }
        : undefined,
      progressPercent: recurringEnabled ? 0 : progressFromServices(services),
      services: recurringEnabled ? [] : services,
      punchList: [],
      createdByUserId: actor.userId,
    });

    await ClientDocumentModel.updateMany(
      {
        organizationId: actor.organizationId,
        clientId: contract.clientId,
        contractId: contract._id,
        deletedAt: null,
      },
      { $set: { projectId: project._id } },
    );

    await DrawingModel.updateMany(
      {
        organizationId: actor.organizationId,
        contractId: contract._id,
        deletedAt: null,
      },
      { $set: { projectId: project._id } },
    );

    if (contract.status === 'signed') {
      contract.status = 'active';
      if (!contract.signedAt) contract.signedAt = new Date();
      await contract.save();
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'projects.create',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Started project ${project.projectNumber} from ${contract.contractNumber}`,
      metadata: { budget, contractId: String(contract._id) },
    });

    return this.getById(actor, String(project._id));
  }

  async update(actor: TenantContext, projectId: string, raw: unknown) {
    const input = updateProjectSchema.parse(raw);
    const designerOnly =
      input.designerUserIds !== undefined && Object.keys(input).every((key) => key === 'designerUserIds');
    const warrantyOnly =
      input.warranty !== undefined &&
      Object.keys(input).every((key) => {
        if (key === 'warranty') return true;
        return input[key as keyof typeof input] === undefined;
      });
    if (!designerOnly) {
      this.permissionResolver.requirePermission(actor, 'projects.manage');
    }
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, designerOnly ? 'projects.assign' : 'projects.manage', project);

    if (project.status === 'done' && !warrantyOnly) {
      throw AppError.badRequest('Completed projects cannot be edited');
    }
    if (project.status === 'done' && warrantyOnly) {
      this.applyWarrantyPatch(project, input.warranty);
      await project.save();
      await this.auditService.record({
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        action: 'projects.update',
        resourceType: 'project',
        resourceId: String(project._id),
        summary: `Updated warranty on project ${project.projectNumber}`,
      });
      return this.getById(actor, String(project._id));
    }

    if (input.title !== undefined) project.title = input.title;
    if (input.status !== undefined) project.status = input.status;
    if (input.projectManagerUserId !== undefined) {
      this.permissionResolver.requirePermission(actor, 'projects.assign');
      const managerId = optionalUserId(input.projectManagerUserId);
      if (!managerId) {
        throw AppError.badRequest('Choose a project manager');
      }
      await this.assertProjectManagers(actor.organizationId, [String(managerId)]);
      project.projectManagerUserId = managerId as never;
    }
    if (input.fieldStaffUserIds !== undefined) {
      this.permissionResolver.requirePermission(actor, 'projects.assign');
      project.fieldStaffUserIds = input.fieldStaffUserIds.map((id) => toObjectId(id, 'userId'));
    }
    if (input.designerUserIds !== undefined) {
      this.permissionResolver.requirePermission(actor, 'projects.assign');
      await this.assertDesigners(actor.organizationId, input.designerUserIds);
      project.designerUserIds = input.designerUserIds.map((id) => toObjectId(id, 'userId'));
    }
    if (input.startDate !== undefined) project.startDate = parseDate(input.startDate);
    if (input.targetCompletionDate !== undefined) {
      // Manual edit resets the baseline so auto-shift starts from this plan.
      const nextTarget = parseDate(input.targetCompletionDate);
      project.targetCompletionDate = nextTarget;
      project.plannedTargetCompletionDate = nextTarget;
    }
    if (input.journalNotes !== undefined) {
      project.journalNotes = input.journalNotes.map((row, index) => ({
        _id: row._id ? toObjectId(row._id, 'noteId') : new Types.ObjectId(),
        body: row.body.trim(),
        noteDate: parseNoteDate(row.noteDate),
        sortOrder: index,
      })) as never;
      project.notes = undefined;
      project.markModified('journalNotes');
    }
    if (input.recurringBilling) {
      project.recurringBilling = {
        enabled: input.recurringBilling.enabled ?? project.recurringBilling?.enabled ?? false,
        startDate:
          input.recurringBilling.startDate !== undefined
            ? parseDate(input.recurringBilling.startDate)
            : project.recurringBilling?.startDate,
        months:
          input.recurringBilling.months === null
            ? undefined
            : (input.recurringBilling.months ?? project.recurringBilling?.months),
        amount:
          input.recurringBilling.amount === null
            ? undefined
            : (input.recurringBilling.amount ?? project.recurringBilling?.amount),
        scope:
          input.recurringBilling.scope === null
            ? undefined
            : (input.recurringBilling.scope ?? project.recurringBilling?.scope),
      } as never;
    }
    if (input.warranty !== undefined) {
      this.applyWarrantyPatch(project, input.warranty);
    }

    await project.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'projects.update',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Updated project ${project.projectNumber}`,
    });

    return this.getById(actor, String(project._id));
  }

  private async actorHasSystemRole(actor: TenantContext, systemKey: string) {
    if (actor.roleIds.length === 0) return false;
    const roleFilter = {
      organizationId: new Types.ObjectId(actor.organizationId),
      systemKey: systemKey as NonNullable<RoleDocument['systemKey']>,
      deletedAt: null,
      _id: { $in: actor.roleIds.map((id) => toObjectId(id, 'roleId')) },
    };
    const match = await RoleModel.findOne(roleFilter).select('_id').lean();
    return Boolean(match);
  }

  private async resolveProjectManagerForCreate(actor: TenantContext, raw?: string) {
    const fromInput = optionalUserId(raw);
    if (fromInput) {
      await this.assertProjectManagers(actor.organizationId, [String(fromInput)]);
      return fromInput;
    }
    if (await this.actorHasSystemRole(actor, 'project_manager')) {
      await this.assertProjectManagers(actor.organizationId, [actor.userId]);
      return new Types.ObjectId(actor.userId);
    }
    throw AppError.badRequest('Choose a project manager');
  }

  private async assertProjectManagers(organizationId: string, userIds: string[]) {
    if (userIds.length === 0) return;
    await this.assertActiveMembers(organizationId, userIds);
    const pmRoles = await RoleModel.find({
      organizationId,
      systemKey: 'project_manager',
      deletedAt: null,
    })
      .select('_id')
      .lean();
    const roleIds = new Set(pmRoles.map((role) => String(role._id)));
    const memberships = await MembershipModel.find({
      organizationId,
      status: 'active',
      userId: { $in: userIds.map((id) => toObjectId(id, 'userId')) },
    })
      .select('userId roleIds')
      .lean();
    const byUser = new Map(memberships.map((row) => [String(row.userId), row]));
    for (const userId of userIds) {
      const roles = (byUser.get(userId)?.roleIds ?? []).map(String);
      if (!roles.some((roleId) => roleIds.has(roleId))) {
        throw AppError.badRequest('Choose a project manager');
      }
    }
  }

  private async assertDesigners(organizationId: string, userIds: string[]) {
    if (userIds.length === 0) return;
    await this.assertActiveMembers(organizationId, userIds);
    const designerRoles = await RoleModel.find({
      organizationId,
      systemKey: 'designer',
      deletedAt: null,
    })
      .select('_id')
      .lean();
    const roleIds = new Set(designerRoles.map((role) => String(role._id)));
    const memberships = await MembershipModel.find({
      organizationId,
      status: 'active',
      userId: { $in: userIds.map((id) => toObjectId(id, 'userId')) },
    })
      .select('userId roleIds')
      .lean();
    const byUser = new Map(memberships.map((row) => [String(row.userId), row]));
    for (const userId of userIds) {
      const roles = (byUser.get(userId)?.roleIds ?? []).map(String);
      if (!roles.some((roleId) => roleIds.has(roleId))) {
        throw AppError.badRequest('Choose a Designer');
      }
    }
  }

  private findServiceStage(project: InstanceType<typeof ProjectModel>, serviceId: string, stageId: string) {
    const service = project.services.id(toObjectId(serviceId, 'serviceId'));
    if (!service) throw AppError.notFound('Service not found');
    const stage = service.stages.id(toObjectId(stageId, 'stageId'));
    if (!stage) throw AppError.notFound('Stage not found');
    return { service, stage };
  }

  private refreshProgress(project: InstanceType<typeof ProjectModel>) {
    for (const service of project.services) {
      service.progressPercent = progressFromStages(
        service.stages.map((stage) => ({ weight: stage.weight ?? 0, status: stage.status ?? 'not_started' })),
      );
    }
    project.progressPercent = progressFromServices(
      project.services.map((service) => ({
        cost: service.cost ?? 0,
        progressPercent: service.progressPercent ?? 0,
      })),
    );
  }

  private assertProjectStagesMutable(project: InstanceType<typeof ProjectModel>) {
    if (project.status === 'done') {
      throw AppError.badRequest('This project is already complete');
    }
    if (project.recurringBilling?.enabled) {
      throw AppError.badRequest('Recurring maintenance projects do not use service stages');
    }
  }

  private assertServiceStagesMutable(service: {
    name?: string;
    actualCost?: number | null;
  }) {
    if (service.actualCost != null) {
      throw AppError.badRequest(
        `Actual cost is already recorded on "${service.name ?? 'this service'}". Stage add/remove/rename/reweight/reorder is blocked.`,
      );
    }
  }

  private sequenceErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Invalid stage sequence.';
  }

  private repositionStageSequence(
    service: { stages: Array<{ _id?: Types.ObjectId; sortOrder?: number | null }> },
    stageId: string,
    afterStageId: StageInsertAfter,
  ) {
    const existingIds = sortedStageIds([...service.stages]);
    let sequence: string[];
    try {
      sequence = sequenceAfterReposition(existingIds, stageId, afterStageId);
    } catch (error) {
      throw AppError.badRequest(this.sequenceErrorMessage(error));
    }
    applyStageSortSequence([...service.stages], sequence);
  }

  private compactStageSortOrder(stages: Array<{ _id?: Types.ObjectId; sortOrder?: number | null }>) {
    applyStageSortSequence(stages, sortedStageIds(stages));
  }

  private validateServiceStageWeights(
    service: { stages: Array<{ name?: string; weight?: number }> },
  ) {
    const error = stageTemplateError(
      service.stages.map((stage) => ({
        name: String(stage.name ?? ''),
        weight: Number(stage.weight ?? 0),
      })),
    );
    if (error) throw AppError.badRequest(error);
  }

  /**
   * Scale integer weights so they sum to `targetSum` (each stage keeps at least 1).
   * Used after delete (target 100), and when add/edit makes room for a fixed weight.
   */
  private scaleWeightsToSum(
    stages: Array<{ weight?: number }>,
    targetSum: number,
  ) {
    if (stages.length === 0) return;
    if (targetSum < stages.length) {
      throw AppError.badRequest(
        `Need at least ${stages.length}% left so every stage can keep a weight of 1.`,
      );
    }
    const raw = stages.map((stage) => Math.max(1, Number(stage.weight ?? 1)));
    const total = raw.reduce((sum, value) => sum + value, 0);
    const scaled = raw.map((value) => Math.max(1, Math.floor((value / total) * targetSum)));
    let used = scaled.reduce((sum, value) => sum + value, 0);
    let index = 0;
    while (used < targetSum && scaled.length > 0) {
      scaled[index % scaled.length]! += 1;
      used += 1;
      index += 1;
    }
    while (used > targetSum && scaled.length > 0) {
      const i = index % scaled.length;
      if (scaled[i]! > 1) {
        scaled[i]! -= 1;
        used -= 1;
      }
      index += 1;
      if (index > scaled.length * 200) break;
    }
    stages.forEach((stage, i) => {
      stage.weight = scaled[i] ?? 1;
    });
  }

  /** Spread integer weights so they still sum to 100 after a delete. */
  private redistributeWeights(stages: Array<{ weight?: number }>) {
    this.scaleWeightsToSum(stages, 100);
  }

  async updateServiceActualCost(
    actor: TenantContext,
    projectId: string,
    serviceId: string,
    raw: unknown,
  ) {
    this.permissionResolver.requirePermission(actor, 'costs.manage');
    const input = updateServiceActualCostSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'costs.manage', project);
    if (project.status === 'done') {
      throw AppError.badRequest('This project is already complete');
    }
    if (project.recurringBilling?.enabled) {
      throw AppError.badRequest('Recurring maintenance projects do not track service costs this way');
    }

    const service = project.services.id(toObjectId(serviceId, 'serviceId'));
    if (!service) throw AppError.notFound('Service not found');
    if (!serviceStagesComplete(service)) {
      throw AppError.badRequest(
        'Finish every stage on this service before recording the actual cost.',
      );
    }

    service.actualCost = input.actualCost;
    service.actualCostRecordedAt = new Date();
    service.actualCostRecordedByUserId = new Types.ObjectId(actor.userId) as never;
    await project.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'costs.manage',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Recorded actual cost $${input.actualCost.toFixed(2)} on service "${service.name}" of ${project.projectNumber}`,
      metadata: {
        serviceId: String(service._id),
        expectedCost: service.cost ?? 0,
        actualCost: input.actualCost,
      },
    });

    return this.getById(actor, String(project._id));
  }

  async updateStage(
    actor: TenantContext,
    projectId: string,
    serviceId: string,
    stageId: string,
    raw: unknown,
  ) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const input = updateStageSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);
    this.assertProjectStagesMutable(project);

    const { service, stage } = this.findServiceStage(project, serviceId, stageId);
    const previousStatus = stage.status;
    const structureChange = input.name !== undefined || input.weight !== undefined;
    if (structureChange) this.assertServiceStagesMutable(service);

    if (input.name !== undefined) stage.name = input.name.trim();
    if (input.weight !== undefined) {
      if (service.stages.length === 1) {
        stage.weight = 100;
      } else {
        const maxWeight = 100 - (service.stages.length - 1);
        if (input.weight > maxWeight) {
          throw AppError.badRequest(
            `Weight can be at most ${maxWeight}% so every other stage keeps at least 1%.`,
          );
        }
        stage.weight = input.weight;
        const siblings = service.stages.filter(
          (item) => String(item._id) !== String(stage._id),
        );
        this.scaleWeightsToSum(siblings, 100 - input.weight);
      }
    }
    if (input.dueDate !== undefined) {
      const nextDue = parseDate(input.dueDate);
      stage.dueDate = nextDue;
      stage.plannedDueDate = nextDue;
    }
    if (input.assignedUserIds !== undefined) {
      await this.assertActiveMembers(actor.organizationId, input.assignedUserIds);
      stage.assignedUserIds = input.assignedUserIds.map((id) => toObjectId(id, 'userId')) as never;
    }
    if (input.notes !== undefined) stage.notes = input.notes;
    if (input.afterStageId !== undefined) {
      this.assertServiceStagesMutable(service);
      const before = sortedStageIds([...service.stages]).join(',');
      this.repositionStageSequence(service, String(stage._id), input.afterStageId);
      const after = sortedStageIds([...service.stages]).join(',');
      if (before !== after) {
        await this.auditService.record({
          organizationId: actor.organizationId,
          actorUserId: actor.userId,
          action: 'stages.manage',
          resourceType: 'project',
          resourceId: String(project._id),
          summary: `Reordered stage "${stage.name}" on "${service.name}" of ${project.projectNumber}`,
          metadata: { serviceId: String(service._id), stageId: String(stage._id) },
        });
      }
    }
    if (input.status !== undefined) {
      stage.status = input.status;
      stage.completedAt = input.status === 'done' ? new Date() : undefined;
    }

    if (structureChange) this.validateServiceStageWeights(service);

    this.refreshProgress(project);
    await project.save();

    if (input.status && input.status !== previousStatus) {
      const notifyKey =
        input.status === 'in_progress' && previousStatus === 'not_started'
          ? 'stage-started'
          : input.status === 'done'
            ? 'stage-done'
            : null;
      if (notifyKey) {
        const options =
          notifyKey === 'stage-done'
            ? await buildStageDoneEmailMedia(
                this.fileService,
                actor,
                stage,
                input.notifyMediaFileIds,
              )
            : undefined;
        await this.notifyClientSafe(
          notifyKey,
          {
            organizationId: actor.organizationId,
            clientId: String(project.clientId),
            projectId: String(project._id),
            projectName: project.title || project.projectNumber,
            stageName: stage.name,
          },
          options,
        );
      }
    }

    return this.getById(actor, String(project._id));
  }

  async addStage(actor: TenantContext, projectId: string, serviceId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const input = addStageSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);
    this.assertProjectStagesMutable(project);

    const service = project.services.id(toObjectId(serviceId, 'serviceId'));
    if (!service) throw AppError.notFound('Service not found');
    this.assertServiceStagesMutable(service);

    if (service.stages.length >= 30) {
      throw AppError.badRequest('A service can have at most 30 stages');
    }

    const name = input.name.trim();
    const stageCount = service.stages.length;
    const used = service.stages.reduce((sum, stage) => sum + Number(stage.weight ?? 0), 0);
    const remaining = 100 - used;
    const suggested =
      remaining >= 1 ? remaining : Math.max(1, Math.floor(100 / (stageCount + 1)));
    const weight = input.weight ?? suggested;
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      throw AppError.badRequest('Weight must be a whole number from 1 to 100.');
    }
    if (stageCount > 0) {
      const maxWeight = 100 - stageCount;
      if (weight > maxWeight) {
        throw AppError.badRequest(
          `Weight can be at most ${maxWeight}% so every existing stage keeps at least 1%.`,
        );
      }
      // Shrink current stages so the new weight still leaves a total of 100.
      this.scaleWeightsToSum(service.stages, 100 - weight);
    }

    const status = input.status ?? 'not_started';
    if (input.assignedUserIds !== undefined) {
      await this.assertActiveMembers(actor.organizationId, input.assignedUserIds);
    }

    const dueDate = input.dueDate !== undefined ? parseDate(input.dueDate) : undefined;
    const existingIds = sortedStageIds([...service.stages]);
    let insertAt = existingIds.length;
    if (stageCount > 0 && input.afterStageId !== undefined && input.afterStageId !== 'end') {
      if (input.afterStageId === 'start') {
        insertAt = 0;
      } else {
        const afterIndex = existingIds.indexOf(input.afterStageId);
        if (afterIndex === -1) {
          throw AppError.badRequest('Stage to insert after was not found on this service.');
        }
        insertAt = afterIndex + 1;
      }
    }
    service.stages.push({
      name,
      weight: stageCount === 0 ? 100 : weight,
      status,
      dueDate,
      plannedDueDate: dueDate,
      notes: input.notes?.trim() ? input.notes.trim() : undefined,
      assignedUserIds:
        input.assignedUserIds !== undefined
          ? (input.assignedUserIds.map((id) => toObjectId(id, 'userId')) as never)
          : undefined,
      completedAt: status === 'done' ? new Date() : undefined,
      sortOrder: insertAt,
    } as never);
    const createdStage = service.stages[service.stages.length - 1];
    if (!createdStage) throw AppError.badRequest('Stage could not be created');
    const sequence = [...existingIds];
    sequence.splice(insertAt, 0, String(createdStage._id));
    applyStageSortSequence(service.stages, sequence);

    this.validateServiceStageWeights(service);
    this.refreshProgress(project);
    await project.save();

    const created = createdStage;
    if (status === 'in_progress' || status === 'done') {
      await this.notifyClientSafe(status === 'in_progress' ? 'stage-started' : 'stage-done', {
        organizationId: actor.organizationId,
        clientId: String(project.clientId),
        projectId: String(project._id),
        projectName: project.title || project.projectNumber,
        stageName: name,
      });
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'stages.manage',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Added stage "${name}" (${stageCount === 0 ? 100 : weight}%) on "${service.name}" of ${project.projectNumber}`,
      metadata: {
        serviceId: String(service._id),
        stageId: created ? String(created._id) : undefined,
        weight: stageCount === 0 ? 100 : weight,
        status,
      },
    });

    return this.getById(actor, String(project._id));
  }

  async reorderStages(
    actor: TenantContext,
    projectId: string,
    serviceId: string,
    raw: unknown,
  ) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const input = reorderStagesSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);
    this.assertProjectStagesMutable(project);

    const service = project.services.id(toObjectId(serviceId, 'serviceId'));
    if (!service) throw AppError.notFound('Service not found');
    this.assertServiceStagesMutable(service);

    const existingIds = sortedStageIds([...service.stages]);
    let sequence: string[];
    try {
      sequence = sequenceFromExplicitOrder(existingIds, input.stageIds);
    } catch (error) {
      throw AppError.badRequest(this.sequenceErrorMessage(error));
    }

    if (sequence.join(',') === existingIds.join(',')) {
      return this.getById(actor, String(project._id));
    }

    applyStageSortSequence([...service.stages], sequence);
    await project.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'stages.manage',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Reordered stages on "${service.name}" of ${project.projectNumber}`,
      metadata: { serviceId: String(service._id), stageIds: sequence },
    });

    return this.getById(actor, String(project._id));
  }

  async deleteStage(actor: TenantContext, projectId: string, serviceId: string, stageId: string) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);
    this.assertProjectStagesMutable(project);

    const { service, stage } = this.findServiceStage(project, serviceId, stageId);
    this.assertServiceStagesMutable(service);

    if (service.stages.length <= 1) {
      throw AppError.badRequest('Keep at least one stage on the service');
    }

    const removedName = stage.name;
    const removedWeight = stage.weight;
    // Drop media refs with the stage; StoredFile cleanup is best-effort via discard if needed later.
    stage.deleteOne();
    this.compactStageSortOrder([...service.stages]);
    this.redistributeWeights(service.stages);
    this.validateServiceStageWeights(service);
    this.refreshProgress(project);
    await project.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'stages.manage',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Removed stage "${removedName}" from "${service.name}" of ${project.projectNumber}`,
      metadata: { serviceId: String(service._id), removedWeight },
    });

    return this.getById(actor, String(project._id));
  }

  async addStagePhoto(
    actor: TenantContext,
    projectId: string,
    serviceId: string,
    stageId: string,
    file: { buffer: Buffer; type: string; name: string },
  ) {
    const permission = this.permissionResolver.hasPermission(actor, 'stages.manage')
      ? 'stages.manage'
      : 'media.upload';
    this.permissionResolver.requirePermission(actor, permission);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, permission, project);
    const { stage } = this.findServiceStage(project, serviceId, stageId);
    const stored = await this.fileService.store(actor, 'stage_photo', file.type, file.name, file.buffer);
    stage.photos.push({ fileId: stored._id, name: stored.originalName } as never);
    await project.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'media.upload',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Added media on stage "${stage.name}" of ${project.projectNumber}`,
    });
    return this.getById(actor, String(project._id));
  }

  async removeStagePhoto(
    actor: TenantContext,
    projectId: string,
    serviceId: string,
    stageId: string,
    photoId: string,
  ) {
    const permission = this.permissionResolver.hasPermission(actor, 'stages.manage')
      ? 'stages.manage'
      : 'media.upload';
    this.permissionResolver.requirePermission(actor, permission);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, permission, project);
    const { stage } = this.findServiceStage(project, serviceId, stageId);
    const photo = stage.photos.id(toObjectId(photoId, 'photoId'));
    if (!photo) throw AppError.notFound('Photo not found');
    const fileId = String(photo.fileId);
    photo.deleteOne();
    await project.save();
    await this.fileService.discard(actor, fileId);
    return this.getById(actor, String(project._id));
  }

  async addPunchItem(actor: TenantContext, projectId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'projects.manage');
    const input = createPunchItemSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'projects.manage', project);

    if (project.status === 'done') {
      throw AppError.badRequest('Cannot add punch items to a completed project');
    }

    const assigneeId = optionalUserId(input.assignedToUserId);
    if (assigneeId) await this.assertActiveMembers(actor.organizationId, [String(assigneeId)]);

    project.punchList.push({
      description: input.description,
      status: 'open',
      assignedToUserId: assigneeId,
      createdByUserId: new Types.ObjectId(actor.userId),
    } as never);

    await project.save();
    return this.getById(actor, String(project._id));
  }

  async updatePunchItem(actor: TenantContext, projectId: string, itemId: string, raw: unknown) {
    const input = updatePunchItemSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    const item = project.punchList.id(toObjectId(itemId, 'punchItemId'));
    if (!item) throw AppError.notFound('Punch item not found');

    const isAssignee = item.assignedToUserId && String(item.assignedToUserId) === actor.userId;
    const canManage = actor.permissions.has('projects.manage') || actor.permissions.has('stages.manage');
    const canMarkOwn =
      actor.permissions.has('tasks.manage') && isAssignee && input.status === 'done' && !input.description;

    if (!canManage && !canMarkOwn) {
      throw AppError.forbidden('Missing permission to update punch item');
    }

    this.assertProjectAccess(
      actor,
      canManage ? (actor.permissions.has('projects.manage') ? 'projects.manage' : 'stages.manage') : 'tasks.manage',
      project,
    );

    if (input.description !== undefined) {
      if (!canManage) throw AppError.forbidden('Only project managers can edit punch descriptions');
      item.description = input.description;
    }
    if (input.assignedToUserId !== undefined) {
      if (!canManage) throw AppError.forbidden('Only project managers can reassign punch items');
      const assigneeId = optionalUserId(input.assignedToUserId);
      if (assigneeId) await this.assertActiveMembers(actor.organizationId, [String(assigneeId)]);
      item.assignedToUserId = (assigneeId ?? null) as never;
    }
    if (input.status !== undefined) {
      item.status = input.status;
      if (input.status === 'done') {
        item.closedAt = new Date();
        item.closedByUserId = new Types.ObjectId(actor.userId) as never;
      } else {
        item.closedAt = undefined;
        item.closedByUserId = undefined;
      }
    }

    await project.save();
    return this.getById(actor, String(project._id));
  }

  async closeProject(actor: TenantContext, projectId: string) {
    this.permissionResolver.requirePermission(actor, 'projects.manage');
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'projects.manage', project);

    if (project.status === 'done') {
      throw AppError.badRequest('Project is already complete');
    }

    const recurring = Boolean(project.recurringBilling?.enabled);
    if (!recurring) {
      const stages = project.services.flatMap((service) => service.stages);
      if (stages.length === 0) {
        throw AppError.badRequest('Add and complete the service stages before closing the project');
      }
      if (stages.some((stage) => stage.status !== 'done')) {
        throw AppError.badRequest('Every service stage must be done before closing the project');
      }
      const missingActual = project.services.filter(
        (service) =>
          (service.stages?.length ?? 0) > 0 &&
          (service.actualCost === undefined || service.actualCost === null),
      );
      if (missingActual.length > 0) {
        throw AppError.badRequest(
          `Record actual cost for every completed service before closing. Missing: ${missingActual
            .map((service) => service.name)
            .join(', ')}.`,
        );
      }
    }

    const openPunch = project.punchList.filter((item) => item.status !== 'done');
    if (openPunch.length > 0) {
      throw AppError.badRequest('Clear the punch list before closing the project');
    }

    project.status = 'done';
    project.completedAt = new Date();
    await project.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'projects.close',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Closed project ${project.projectNumber}`,
    });

    await this.notifyClientSafe('project-complete', {
      organizationId: actor.organizationId,
      clientId: String(project.clientId),
      projectId: String(project._id),
      projectName: project.title || project.projectNumber,
    });

    return this.getById(actor, String(project._id));
  }

  async softDelete(actor: TenantContext, projectId: string) {
    this.permissionResolver.requirePermission(actor, 'projects.manage');
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'projects.manage', project);
    project.deletedAt = new Date();
    await project.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'projects.delete',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Archived project ${project.projectNumber}`,
    });
    return { success: true };
  }

  private async assertActiveMembers(organizationId: string, userIds: string[]) {
    const unique = [...new Set(userIds.filter(Boolean))];
    if (!unique.length) return;
    const found = await MembershipModel.countDocuments({
      organizationId: toObjectId(organizationId, 'organizationId'),
      status: 'active',
      userId: { $in: unique.map((id) => toObjectId(id, 'userId')) },
    });
    if (found !== unique.length) {
      throw AppError.badRequest('Choose active people from this company');
    }
  }
}
