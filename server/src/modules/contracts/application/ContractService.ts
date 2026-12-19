import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { countBy, paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AccessService } from '../../access/application/AccessService.js';
import { ApprovalRequestModel } from '../../access/infrastructure/ApprovalRequestModel.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { FileService } from '../../files/application/FileService.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';
import { QuoteModel } from '../../quotes/infrastructure/QuoteModel.js';
import { documentBrandIdForWorkType } from '../../../shared/documentBrand.js';
import { assertDesignServicePresent } from '../../quotes/domain/designWork.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { ClientDocumentModel } from '../../clients/infrastructure/ClientDocumentModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import {
  CONTRACT_STATUSES,
  ContractModel,
} from '../infrastructure/ContractModel.js';

/** Draft is included so a quote can become a contract without an email to the client. */
const CONVERTIBLE_QUOTE_STATUSES = new Set(['draft', 'approved', 'sent', 'accepted']);

export const createFromQuoteSchema = z.object({
  quoteId: z.string().min(1),
  title: z.string().min(1).max(200).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  status: z.enum(['draft', 'signed', 'active']).optional(),
  contractFileName: z.string().max(240).optional(),
  contractFileUrl: z.string().url().optional().or(z.literal('')),
  notes: z.string().max(4000).optional(),
});

export const updateContractSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  status: z.enum(CONTRACT_STATUSES).optional(),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  contractFileName: z.string().max(240).optional(),
  contractFileUrl: z.string().url().optional().or(z.literal('')),
  notes: z.string().max(4000).optional(),
});

export const createChangeOrderSchema = z.object({
  description: z.string().min(1).max(500),
  value: z.number().refine((value) => value !== 0, 'Change order value cannot be zero'),
  reason: z.string().max(1000).optional(),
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

function approvedChangeOrderSum(
  changeOrders: Array<{ status?: string; value?: number }>,
) {
  return (changeOrders ?? [])
    .filter((item) => item.status === 'approved')
    .reduce((sum, item) => sum + (item.value ?? 0), 0);
}

export class ContractService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly accessService: AccessService,
    private readonly fileService: FileService,
    private readonly communicationService?: CommunicationService,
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

  private async nextContractNumber(organizationId: string) {
    const year = new Date().getFullYear();
    const prefix = `C-${year}-`;
    const latest = await ContractModel.findOne({
      organizationId,
      contractNumber: { $regex: `^${prefix}` },
    })
      .sort({ contractNumber: -1 })
      .select('contractNumber')
      .lean();
    const next = latest?.contractNumber
      ? Number(String(latest.contractNumber).split('-').pop()) + 1
      : 1;
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  async list(
    actor: TenantContext,
    query: {
      clientId?: string;
      quoteId?: string;
      status?: string;
      q?: string;
      locationId?: string;
    } & PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'contracts.view');
    const filter: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
      ...this.locationFilter(actor, 'contracts.view', query.locationId),
    };
    if (query.clientId) filter.clientId = toObjectId(query.clientId, 'clientId');
    if (query.quoteId) filter.quoteId = toObjectId(query.quoteId, 'quoteId');
    if (query.status) filter.status = query.status;
    if (query.q?.trim()) {
      filter.$or = [
        { title: { $regex: query.q.trim(), $options: 'i' } },
        { contractNumber: { $regex: query.q.trim(), $options: 'i' } },
      ];
    }

    const paging = { page: query.page, pageSize: query.pageSize };
    const [page, counts] = await Promise.all([
      paginate(
        ContractModel.find(filter)
          .populate('clientId', 'name email phone type')
          .populate('locationId', 'name code')
          .populate('quoteId', 'quoteNumber title grandTotal status workType projectTypes')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      countBy(ContractModel, filter, 'status', CONTRACT_STATUSES),
    ]);
    return { ...page, counts };
  }

  async getById(actor: TenantContext, contractId: string) {
    this.permissionResolver.requirePermission(actor, 'contracts.view');
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    })
      .populate('clientId', 'name email phone type address')
      .populate('locationId', 'name code address')
      .populate('quoteId', 'quoteNumber title grandTotal status workType projectTypes')
      .lean();
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.view', {
      locationId: String(contract.locationId?._id ?? contract.locationId),
    });
    // Older uploads lived only on the contract. Mirror them into Documents once.
    await this.syncContractFileDocuments(actor, {
      _id: contract._id,
      organizationId: contract.organizationId,
      clientId:
        typeof contract.clientId === 'object' && contract.clientId && '_id' in contract.clientId
          ? (contract.clientId as { _id: Types.ObjectId })._id
          : (contract.clientId as Types.ObjectId),
      files: contract.files as Array<{ fileId: Types.ObjectId; name: string }>,
      createdByUserId: contract.createdByUserId as Types.ObjectId | undefined,
    });
    return contract;
  }

  /** Contract attachments also appear as Documents with segment Contract. */
  private async syncContractFileDocuments(
    actor: TenantContext,
    contract: {
      _id: Types.ObjectId;
      organizationId: Types.ObjectId;
      clientId: Types.ObjectId;
      files?: Array<{ fileId: Types.ObjectId; name: string }>;
      createdByUserId?: Types.ObjectId | null;
    },
  ) {
    const files = contract.files ?? [];
    if (files.length === 0) return;
    const project = await ProjectModel.findOne({
      organizationId: contract.organizationId,
      contractId: contract._id,
      deletedAt: null,
    })
      .select('_id')
      .lean();
    for (const file of files) {
      const existing = await ClientDocumentModel.findOne({
        organizationId: contract.organizationId,
        contractId: contract._id,
        fileId: file.fileId,
        deletedAt: null,
      })
        .select('_id')
        .lean();
      if (existing) continue;
      await ClientDocumentModel.create({
        organizationId: contract.organizationId,
        clientId: contract.clientId,
        contractId: contract._id,
        projectId: project?._id,
        category: 'contract',
        name: String(file.name || 'Contract file').slice(0, 160),
        fileId: file.fileId,
        addedByUserId: contract.createdByUserId ?? actor.userId,
      });
    }
  }

  private async softDeleteMirroredDocuments(
    organizationId: Types.ObjectId,
    contractId: Types.ObjectId,
    storedFileId: string,
  ) {
    await ClientDocumentModel.updateMany(
      {
        organizationId,
        contractId,
        fileId: toObjectId(storedFileId, 'fileId'),
        category: 'contract',
        deletedAt: null,
      },
      { $set: { deletedAt: new Date() } },
    );
  }

  async createFromQuote(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'contracts.manage');
    const input = createFromQuoteSchema.parse(raw);
    const quote = await QuoteModel.findOne({
      _id: toObjectId(input.quoteId, 'quoteId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!quote) throw AppError.notFound('Quote not found');
    if (quote.status === 'declined' || quote.status === 'expired') {
      throw AppError.badRequest('Declined or expired quotes cannot become contracts');
    }
    if (quote.status === 'pending_approval' || (quote.status === 'draft' && quote.needsApproval)) {
      throw AppError.badRequest('Quote needs approval before it can become a contract.');
    }
    if (!CONVERTIBLE_QUOTE_STATUSES.has(quote.status)) {
      throw AppError.badRequest('This quote cannot become a contract');
    }
    if (!quote.title?.trim() || !quote.lines?.length || !quote.clientId || !quote.locationId) {
      throw AppError.badRequest(
        'Add a client, branch, project name, and at least one service line.',
      );
    }
    if (quote.designAvailable === false) {
      await assertDesignServicePresent(actor.organizationId, quote.lines);
    }

    this.permissionResolver.assertResourceAccess(actor, 'contracts.manage', {
      locationId: String(quote.locationId),
    });

    const existing = await ContractModel.findOne({
      organizationId: actor.organizationId,
      quoteId: quote._id,
      deletedAt: null,
    }).lean();
    if (existing) {
      throw AppError.conflict('A contract already exists for this quote');
    }

    const originalValue = Number(quote.grandTotal || 0);
    const status = input.status ?? 'draft';
    const contract = await ContractModel.create({
      organizationId: actor.organizationId,
      locationId: quote.locationId,
      clientId: quote.clientId,
      quoteId: quote._id,
      contractNumber: await this.nextContractNumber(actor.organizationId),
      title: input.title || quote.title,
      status,
      originalValue,
      currentValue: originalValue,
      startDate: parseDate(input.startDate),
      endDate: parseDate(input.endDate),
      signedAt: status === 'signed' || status === 'active' ? new Date() : undefined,
      contractFileName: input.contractFileName,
      contractFileUrl: input.contractFileUrl || undefined,
      notes: input.notes,
      createdByUserId: actor.userId,
      changeOrders: [],
    });

    if (quote.status !== 'accepted') {
      quote.status = 'accepted';
      quote.acceptedAt = new Date();
      await quote.save();
    }

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'contracts.create',
      resourceType: 'contract',
      resourceId: String(contract._id),
      summary: `Created contract ${contract.contractNumber} from ${quote.quoteNumber}`,
    });

    return this.getById(actor, String(contract._id));
  }

  async update(actor: TenantContext, contractId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'contracts.manage');
    const input = updateContractSchema.parse(raw);
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.manage', {
      locationId: String(contract.locationId),
    });

    if (input.title !== undefined) contract.title = input.title;
    if (input.status !== undefined) {
      contract.status = input.status;
      if ((input.status === 'signed' || input.status === 'active') && !contract.signedAt) {
        contract.signedAt = new Date();
      }
    }
    if (input.startDate !== undefined) contract.startDate = parseDate(input.startDate) ?? undefined;
    if (input.endDate !== undefined) contract.endDate = parseDate(input.endDate) ?? undefined;
    if (input.contractFileName !== undefined) contract.contractFileName = input.contractFileName;
    if (input.contractFileUrl !== undefined) {
      contract.contractFileUrl = input.contractFileUrl || undefined;
    }
    if (input.notes !== undefined) contract.notes = input.notes;

    await contract.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'contracts.update',
      resourceType: 'contract',
      resourceId: String(contract._id),
      summary: `Updated contract ${contract.contractNumber}`,
    });

    return this.getById(actor, String(contract._id));
  }

  async addChangeOrder(actor: TenantContext, contractId: string, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'change_orders.manage');
    const input = createChangeOrderSchema.parse(raw);
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'change_orders.manage', {
      locationId: String(contract.locationId),
    });
    if (contract.status === 'closed') {
      throw AppError.badRequest('Completed contracts cannot take change orders');
    }

    const absCents = Math.round(Math.abs(input.value) * 100);
    const percentOfOriginal =
      contract.originalValue > 0
        ? (Math.abs(input.value) / contract.originalValue) * 100
        : undefined;

    const evaluation = await this.accessService.evaluateLimit(
      actor,
      'change_order',
      absCents,
      percentOfOriginal,
    );

    const changeOrder = {
      description: input.description,
      value: input.value,
      reason: input.reason,
      status: evaluation.requiresApproval ? ('pending' as const) : ('approved' as const),
      approvedAt: evaluation.requiresApproval ? undefined : new Date(),
      createdByUserId: new Types.ObjectId(actor.userId),
    };

    contract.changeOrders.push(changeOrder as (typeof contract.changeOrders)[number]);
    const created = contract.changeOrders.at(-1);
    if (!created) {
      throw AppError.internal('Failed to create change order');
    }
    const changeOrderId = String(created._id);

    if (evaluation.requiresApproval) {
      const approval = await ApprovalRequestModel.create({
        organizationId: actor.organizationId,
        locationId: contract.locationId,
        limitType: 'change_order',
        status: 'pending',
        requestedByUserId: actor.userId,
        requestedAmountCents: absCents,
        requestedPercent: percentOfOriginal,
        reason: input.reason || input.description,
        resourceType: 'contract_change_order',
        resourceId: `${String(contract._id)}:${changeOrderId}`,
        metadata: {
          contractId: String(contract._id),
          contractNumber: contract.contractNumber,
          changeOrderId,
          value: input.value,
          description: input.description,
        },
      });
      created.approvalRequestId = approval._id;
      await contract.save();

      await this.auditService.record({
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        action: 'change_orders.request',
        resourceType: 'contract',
        resourceId: String(contract._id),
        summary: `Change order pending approval on ${contract.contractNumber}`,
        metadata: { changeOrderId, value: input.value },
      });

      if (this.communicationService) {
        try {
          const client = await ClientModel.findById(contract.clientId).select('name').lean();
          const sourceQuote = await QuoteModel.findById(contract.quoteId).select('workType').lean();
          await this.communicationService.notifyStaff('staff-approval-required', {
            organizationId: actor.organizationId,
            recipientMode: 'approval',
            projectName: contract.title || contract.contractNumber,
            clientId: String(contract.clientId),
            clientName: client?.name || 'Client',
            brandId: documentBrandIdForWorkType(sourceQuote?.workType),
            status: `Change order on ${contract.contractNumber}: ${input.description}`,
            amount: `$${Math.abs(input.value).toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`,
          });
        } catch (error) {
          console.error('[messages] staff-approval-required (change order) failed', error);
        }
      }
    } else {
      contract.currentValue = Math.max(
        0,
        contract.originalValue + approvedChangeOrderSum(contract.changeOrders),
      );
      await contract.save();

      await this.auditService.record({
        organizationId: actor.organizationId,
        actorUserId: actor.userId,
        action: 'change_orders.apply',
        resourceType: 'contract',
        resourceId: String(contract._id),
        summary: `Applied change order on ${contract.contractNumber}`,
        metadata: { changeOrderId, value: input.value },
      });
    }

    return this.getById(actor, String(contract._id));
  }

  async applyChangeOrderDecision(
    organizationId: string,
    resourceId: string,
    decision: 'approved' | 'rejected',
    actorUserId: string,
  ) {
    const [contractId, changeOrderId] = resourceId.split(':');
    if (!contractId || !changeOrderId) return null;

    const contract = await ContractModel.findOne({
      _id: contractId,
      organizationId,
      deletedAt: null,
    });
    if (!contract) return null;

    const changeOrder = contract.changeOrders.id(changeOrderId);
    if (!changeOrder || changeOrder.status !== 'pending') return contract;

    changeOrder.status = decision;
    if (decision === 'approved') {
      changeOrder.approvedAt = new Date();
      contract.currentValue = Math.max(
        0,
        contract.originalValue + approvedChangeOrderSum(contract.changeOrders),
      );
    }
    await contract.save();

    await this.auditService.record({
      organizationId,
      actorUserId,
      action: `change_orders.${decision}`,
      resourceType: 'contract',
      resourceId: String(contract._id),
      summary: `${decision} change order on ${contract.contractNumber}`,
      metadata: { changeOrderId, value: changeOrder.value },
    });

    return contract;
  }

  async addFile(
    actor: TenantContext,
    contractId: string,
    file: { buffer: Buffer; type: string; name: string },
  ) {
    this.permissionResolver.requirePermission(actor, 'contracts.manage');
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.manage', {
      locationId: String(contract.locationId),
    });
    const stored = await this.fileService.store(
      actor,
      'contract_file',
      file.type,
      file.name,
      file.buffer,
    );
    contract.files.push({ fileId: stored._id, name: stored.originalName } as never);
    await contract.save();
    await this.syncContractFileDocuments(actor, contract);
    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'contracts.manage',
      resourceType: 'contract',
      resourceId: String(contract._id),
      summary: `Uploaded "${stored.originalName}" on ${contract.contractNumber}`,
    });
    return this.getById(actor, String(contract._id));
  }

  async removeFile(actor: TenantContext, contractId: string, fileId: string) {
    this.permissionResolver.requirePermission(actor, 'contracts.manage');
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.manage', {
      locationId: String(contract.locationId),
    });
    const entry = contract.files.id(toObjectId(fileId, 'fileId'));
    if (!entry) throw AppError.notFound('File not found');
    const storedId = String(entry.fileId);
    await this.softDeleteMirroredDocuments(contract.organizationId as Types.ObjectId, contract._id, storedId);
    entry.deleteOne();
    await contract.save();
    await this.fileService.discard(actor, storedId);
    return this.getById(actor, String(contract._id));
  }

  async softDelete(actor: TenantContext, contractId: string) {
    this.permissionResolver.requirePermission(actor, 'contracts.manage');
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissionResolver.assertResourceAccess(actor, 'contracts.manage', {
      locationId: String(contract.locationId),
    });
    contract.deletedAt = new Date();
    await contract.save();
    return { id: String(contract._id), deleted: true };
  }
}
