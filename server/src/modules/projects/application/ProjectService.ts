import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { QuoteModel } from '../../quotes/infrastructure/QuoteModel.js';
import {
  PROJECT_STATUSES,
  PROJECT_TYPES,
  ProjectModel,
  PUNCH_STATUSES,
  STAGE_STATUSES,
} from '../infrastructure/ProjectModel.js';

const STARTABLE_CONTRACT_STATUSES = new Set(['signed', 'active']);

const objectIdString = z.string().min(1);

export const createFromContractSchema = z.object({
  contractId: objectIdString,
  title: z.string().min(1).max(200).optional(),
  projectType: z.enum(PROJECT_TYPES).optional(),
  siteSupervisorUserId: objectIdString.optional().or(z.literal('')),
  projectManagerUserId: objectIdString.optional().or(z.literal('')),
  startDate: z.string().optional(),
  targetCompletionDate: z.string().optional(),
  notes: z.string().max(4000).optional(),
  recurringBilling: z
    .object({
      enabled: z.boolean().optional(),
      startDate: z.string().optional(),
      months: z.number().int().min(1).max(120).optional(),
      amount: z.number().min(0).optional(),
      scope: z.string().max(2000).optional(),
    })
    .optional(),
  stages: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        dueDate: z.string().optional(),
      }),
    )
    .optional(),
});

export const updateProjectSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  projectType: z.enum(PROJECT_TYPES).optional(),
  status: z.enum(['active', 'on_hold']).optional(),
  siteSupervisorUserId: objectIdString.nullable().optional().or(z.literal('')),
  projectManagerUserId: objectIdString.nullable().optional().or(z.literal('')),
  fieldStaffUserIds: z.array(objectIdString).optional(),
  startDate: z.string().nullable().optional(),
  targetCompletionDate: z.string().nullable().optional(),
  notes: z.string().max(4000).optional(),
  recurringBilling: z
    .object({
      enabled: z.boolean().optional(),
      startDate: z.string().nullable().optional(),
      months: z.number().int().min(1).max(120).nullable().optional(),
      amount: z.number().min(0).nullable().optional(),
      scope: z.string().max(2000).nullable().optional(),
    })
    .optional(),
});

export const createStageSchema = z.object({
  name: z.string().min(1).max(120),
  dueDate: z.string().optional(),
  assignedUserIds: z.array(objectIdString).optional(),
  notes: z.string().max(2000).optional(),
});

export const updateStageSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  status: z.enum(STAGE_STATUSES).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  dueDate: z.string().nullable().optional(),
  assignedUserIds: z.array(objectIdString).optional(),
  notes: z.string().max(2000).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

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

function optionalUserId(value?: string | null) {
  if (value == null || value === '') return undefined;
  return toObjectId(value, 'userId');
}

function projectAssignedUserIds(project: {
  siteSupervisorUserId?: Types.ObjectId | null;
  projectManagerUserId?: Types.ObjectId | null;
  fieldStaffUserIds?: Types.ObjectId[] | null;
  createdByUserId?: Types.ObjectId | null;
}) {
  return [
    project.siteSupervisorUserId,
    project.projectManagerUserId,
    project.createdByUserId,
    ...(project.fieldStaffUserIds ?? []),
  ]
    .filter(Boolean)
    .map((id) => String(id));
}

export class ProjectService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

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

    return {};
  }

  private assertProjectAccess(
    actor: TenantContext,
    permissionKey: string,
    project: {
      locationId: Types.ObjectId | { _id?: Types.ObjectId };
      siteSupervisorUserId?: Types.ObjectId | null;
      projectManagerUserId?: Types.ObjectId | null;
      fieldStaffUserIds?: Types.ObjectId[] | null;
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

  async list(
    actor: TenantContext,
    query: {
      clientId?: string;
      contractId?: string;
      status?: string;
      projectType?: string;
      q?: string;
      locationId?: string;
    },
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
    if (query.projectType) filter.projectType = query.projectType;
    if (query.q?.trim()) {
      filter.$or = [
        { title: { $regex: query.q.trim(), $options: 'i' } },
        { projectNumber: { $regex: query.q.trim(), $options: 'i' } },
      ];
    }

    return ProjectModel.find(filter)
      .populate('clientId', 'name email phone type address')
      .populate('locationId', 'name code')
      .populate('contractId', 'contractNumber title status currentValue')
      .populate('quoteId', 'quoteNumber title totalCost grandTotal status projectType')
      .populate('siteSupervisorUserId', 'firstName lastName email')
      .populate('projectManagerUserId', 'firstName lastName email')
      .sort({ updatedAt: -1 })
      .lean();
  }

  async getById(actor: TenantContext, projectId: string) {
    this.permissionResolver.requirePermission(actor, 'projects.view');
    const project = await ProjectModel.findOne({
      _id: toObjectId(projectId, 'projectId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name email phone type address')
      .populate('locationId', 'name code')
      .populate('contractId', 'contractNumber title status currentValue')
      .populate('quoteId', 'quoteNumber title totalCost grandTotal status projectType')
      .populate('siteSupervisorUserId', 'firstName lastName email')
      .populate('projectManagerUserId', 'firstName lastName email')
      .lean();
    if (!project) throw AppError.notFound('Project not found');
    this.assertProjectAccess(actor, 'projects.view', project as never);
    return project;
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
    const projectType =
      input.projectType ??
      (PROJECT_TYPES.includes(quote.projectType as (typeof PROJECT_TYPES)[number])
        ? (quote.projectType as (typeof PROJECT_TYPES)[number])
        : 'landscape');

    const stages = (input.stages ?? []).map((stage, index) => ({
      name: stage.name,
      dueDate: parseDate(stage.dueDate),
      status: 'not_started' as const,
      progressPercent: 0,
      assignedUserIds: [],
      sortOrder: index,
    }));

    const recurringEnabled = Boolean(input.recurringBilling?.enabled);
    const project = await ProjectModel.create({
      organizationId: actor.organizationId,
      locationId: contract.locationId,
      clientId: contract.clientId,
      contractId: contract._id,
      quoteId: contract.quoteId,
      projectNumber: await this.nextProjectNumber(actor.organizationId),
      title: input.title || contract.title,
      projectType,
      status: 'active',
      budget,
      siteSupervisorUserId: optionalUserId(input.siteSupervisorUserId),
      projectManagerUserId: optionalUserId(input.projectManagerUserId),
      fieldStaffUserIds: [],
      startDate: parseDate(input.startDate) ?? contract.startDate,
      targetCompletionDate: parseDate(input.targetCompletionDate) ?? contract.endDate,
      notes: input.notes,
      recurringBilling: {
        enabled: recurringEnabled,
        startDate: parseDate(input.recurringBilling?.startDate),
        months: input.recurringBilling?.months,
        amount: input.recurringBilling?.amount,
        scope: input.recurringBilling?.scope,
      },
      stages: recurringEnabled ? [] : stages,
      punchList: [],
      createdByUserId: actor.userId,
    });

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
    this.permissionResolver.requirePermission(actor, 'projects.manage');
    const input = updateProjectSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'projects.manage', project);

    if (project.status === 'done') {
      throw AppError.badRequest('Completed projects cannot be edited');
    }

    if (input.title !== undefined) project.title = input.title;
    if (input.projectType !== undefined) project.projectType = input.projectType;
    if (input.status !== undefined) project.status = input.status;
    if (input.siteSupervisorUserId !== undefined) {
      project.siteSupervisorUserId = optionalUserId(input.siteSupervisorUserId) as never;
    }
    if (input.projectManagerUserId !== undefined) {
      project.projectManagerUserId = optionalUserId(input.projectManagerUserId) as never;
    }
    if (input.fieldStaffUserIds !== undefined) {
      this.permissionResolver.requirePermission(actor, 'projects.assign');
      project.fieldStaffUserIds = input.fieldStaffUserIds.map((id) => toObjectId(id, 'userId'));
    }
    if (input.startDate !== undefined) project.startDate = parseDate(input.startDate);
    if (input.targetCompletionDate !== undefined) {
      project.targetCompletionDate = parseDate(input.targetCompletionDate);
    }
    if (input.notes !== undefined) project.notes = input.notes;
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

  async addStage(actor: TenantContext, projectId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const input = createStageSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);

    if (project.status === 'done') {
      throw AppError.badRequest('Cannot add stages to a completed project');
    }
    if (project.recurringBilling?.enabled) {
      throw AppError.badRequest('Recurring maintenance projects do not use stages');
    }

    const sortOrder =
      project.stages.reduce((max, stage) => Math.max(max, stage.sortOrder ?? 0), -1) + 1;

    project.stages.push({
      name: input.name,
      dueDate: parseDate(input.dueDate),
      status: 'not_started',
      progressPercent: 0,
      assignedUserIds: (input.assignedUserIds ?? []).map((id) => toObjectId(id, 'userId')),
      notes: input.notes,
      sortOrder,
    } as never);

    await project.save();
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'stages.create',
      resourceType: 'project',
      resourceId: String(project._id),
      summary: `Added stage "${input.name}" on ${project.projectNumber}`,
    });

    return this.getById(actor, String(project._id));
  }

  async updateStage(actor: TenantContext, projectId: string, stageId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const input = updateStageSchema.parse(raw);
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);

    const stage = project.stages.id(toObjectId(stageId, 'stageId'));
    if (!stage) throw AppError.notFound('Stage not found');

    if (input.name !== undefined) stage.name = input.name;
    if (input.dueDate !== undefined) stage.dueDate = parseDate(input.dueDate);
    if (input.assignedUserIds !== undefined) {
      stage.assignedUserIds = input.assignedUserIds.map((id) => toObjectId(id, 'userId')) as never;
    }
    if (input.notes !== undefined) stage.notes = input.notes;
    if (input.sortOrder !== undefined) stage.sortOrder = input.sortOrder;
    if (input.progressPercent !== undefined) stage.progressPercent = input.progressPercent;
    if (input.status !== undefined) {
      stage.status = input.status;
      if (input.status === 'done') {
        stage.progressPercent = 100;
        stage.completedAt = new Date();
      } else if (input.status === 'not_started') {
        stage.progressPercent = input.progressPercent ?? 0;
        stage.completedAt = undefined;
      } else {
        stage.completedAt = undefined;
        if (stage.progressPercent === 0) stage.progressPercent = input.progressPercent ?? 1;
      }
    }

    await project.save();
    return this.getById(actor, String(project._id));
  }

  async deleteStage(actor: TenantContext, projectId: string, stageId: string) {
    this.permissionResolver.requirePermission(actor, 'stages.manage');
    const project = await this.loadProjectDoc(actor, projectId);
    this.assertProjectAccess(actor, 'stages.manage', project);
    const stage = project.stages.id(toObjectId(stageId, 'stageId'));
    if (!stage) throw AppError.notFound('Stage not found');
    stage.deleteOne();
    await project.save();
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

    project.punchList.push({
      description: input.description,
      status: 'open',
      assignedToUserId: optionalUserId(input.assignedToUserId),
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
      if (!canManage) throw AppError.forbidden('Only supervisors can edit punch descriptions');
      item.description = input.description;
    }
    if (input.assignedToUserId !== undefined) {
      if (!canManage) throw AppError.forbidden('Only supervisors can reassign punch items');
      item.assignedToUserId = optionalUserId(input.assignedToUserId) as never;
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
      if (project.stages.length === 0) {
        throw AppError.badRequest('Add and complete stages before closing the project');
      }
      const incomplete = project.stages.filter((stage) => stage.status !== 'done');
      if (incomplete.length > 0) {
        throw AppError.badRequest('All stages must be done before closing the project');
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
}
