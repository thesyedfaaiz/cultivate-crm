import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { clientLocationIdList } from '../../clients/domain/clientLocations.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { PARTNER_TRADE_IDS } from '../../catalog/domain/partnerTrades.js';
import { PaymentModel } from '../infrastructure/PaymentModel.js';
import { PAYMENT_METHOD_IDS } from '../domain/paymentMethods.js';
import { loadPartnerShares } from '../domain/partnerLedger.js';
import type { CommunicationService } from '../../communications/application/CommunicationService.js';

const PAYABLE_STATUSES = ['signed', 'active', 'closed'] as const;
const PARTNER_KINDS = ['subcontractor', 'designer', 'both'] as const;

const recordPaymentSchema = z
  .object({
    clientId: z.string().min(1).optional(),
    contractId: z.string().min(1).optional(),
    projectId: z.string().min(1).optional(),
    direction: z.enum(['client', 'partner']).default('client'),
    amount: z.number().positive().max(100_000_000),
    paidAt: z.string().min(8),
    method: z.enum(PAYMENT_METHOD_IDS),
    note: z.string().max(500).optional(),
    partnerId: z.string().min(1).optional(),
    trade: z.string().max(40).optional(),
  })
  .refine((value) => value.direction === 'partner' || Boolean(value.projectId || (value.clientId && value.contractId)), {
    message: 'Provide projectId, or clientId with contractId',
  })
  .refine((value) => value.direction !== 'partner' || Boolean(value.projectId && value.partnerId), {
    message: 'Partner payments need the project and the partner',
  });

type PaymentTableQuery = {
  direction?: string;
  method?: string;
  partnerType?: string;
  trade?: string;
  q?: string;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Client receipts. Older rows have no direction and still count. Partner payouts never do. */
function clientMoney<T extends object>(filter: T) {
  return { ...filter, direction: { $ne: 'partner' as const } };
}

function toObjectId(id: string, label: string) {
  if (!Types.ObjectId.isValid(id)) throw AppError.badRequest(`Invalid ${label}`);
  return new Types.ObjectId(id);
}

function toCents(value: number) {
  return Math.round(Number(value) * 100);
}

function fromCents(cents: number) {
  return cents / 100;
}

/** Calendar day, allowing one UTC day of slack so a local "today" is accepted. */
function parsePaidDay(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (!match) throw AppError.badRequest('Payment date is invalid');
  const day = match[1]!;
  const latest = new Date();
  latest.setUTCDate(latest.getUTCDate() + 1);
  if (day > latest.toISOString().slice(0, 10)) {
    throw AppError.badRequest('Payment date cannot be in the future');
  }
  return new Date(`${day}T00:00:00.000Z`);
}

function personName(user: unknown) {
  if (!user || typeof user !== 'object') return null;
  const record = user as { firstName?: string; lastName?: string };
  const name = `${record.firstName ?? ''} ${record.lastName ?? ''}`.trim();
  return name || null;
}

type ContractLean = {
  _id: Types.ObjectId;
  contractNumber?: string;
  title?: string;
  status?: string;
  currentValue?: number;
  clientId?: Types.ObjectId;
  locationId?: Types.ObjectId;
};

type ProjectLean = {
  _id: Types.ObjectId;
  projectNumber?: string;
  title?: string;
  status?: string;
  contractId?: Types.ObjectId;
  clientId?: Types.ObjectId;
};

export class PaymentService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
    private readonly communicationService?: CommunicationService,
  ) {}

  async list(
    actor: TenantContext,
    query: { clientId?: string; projectId?: string } & PaymentTableQuery,
    paging: PageQuery,
  ) {
    this.permissionResolver.requirePermission(actor, 'payments.view');

    if (query.projectId) {
      return this.listForProject(actor, query.projectId, paging, query);
    }
    if (query.clientId) {
      return this.listForClient(actor, query.clientId, paging);
    }
    throw AppError.badRequest('clientId or projectId is required');
  }

  private async listForClient(actor: TenantContext, clientId: string, paging: PageQuery) {
    const client = await this.loadClient(actor, clientId, 'payments.view');
    // Prefer ObjectIds from loaded docs — aggregate() does not cast strings.
    const organizationId = client.organizationId;

    const filter = clientMoney({
      organizationId,
      clientId: client._id,
      deletedAt: null,
    });

    const [page, receivedByContract, contracts, projects] = await Promise.all([
      paginate(
        PaymentModel.find(filter)
          .populate('contractId', 'contractNumber title status currentValue')
          .populate('recordedByUserId', 'firstName lastName')
          .sort({ createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      PaymentModel.aggregate<{ _id: Types.ObjectId; received: number }>([
        { $match: filter },
        { $group: { _id: '$contractId', received: { $sum: '$amount' } } },
      ]),
      ContractModel.find({
        organizationId,
        clientId: client._id,
        deletedAt: null,
        status: { $in: PAYABLE_STATUSES },
      })
        .select('contractNumber title status currentValue')
        .sort({ createdAt: -1 })
        .lean(),
      ProjectModel.find({
        organizationId,
        clientId: client._id,
        deletedAt: null,
      })
        .select('projectNumber title status contractId')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const receivedCents = new Map<string, number>();
    for (const row of receivedByContract) {
      receivedCents.set(String(row._id), toCents(row.received));
    }

    const projectByContract = new Map<string, ProjectLean>();
    for (const project of projects as ProjectLean[]) {
      if (project.contractId) projectByContract.set(String(project.contractId), project);
    }

    const contractSummaries = (contracts as ContractLean[]).map((contract) => {
      const currentCents = toCents(contract.currentValue ?? 0);
      const got = receivedCents.get(String(contract._id)) ?? 0;
      return {
        _id: String(contract._id),
        contractNumber: contract.contractNumber ?? '',
        title: contract.title ?? '',
        status: contract.status ?? '',
        currentValue: fromCents(currentCents),
        received: fromCents(got),
        balance: fromCents(currentCents - got),
      };
    });

    const projectCards = contractSummaries.map((contract) => {
      const project = projectByContract.get(contract._id);
      return {
        projectId: project ? String(project._id) : null,
        projectNumber: project?.projectNumber,
        projectTitle: project?.title,
        projectStatus: project?.status,
        contractId: contract._id,
        contractNumber: contract.contractNumber,
        title: contract.title,
        status: contract.status,
        currentValue: contract.currentValue,
        received: contract.received,
        balance: contract.balance,
      };
    });

    const received = fromCents([...receivedCents.values()].reduce((sum, value) => sum + value, 0));
    const outstanding = fromCents(
      contractSummaries.reduce((sum, contract) => sum + Math.max(0, toCents(contract.balance)), 0),
    );

    return {
      ...page,
      items: page.items.map((item) => this.present(item)),
      summary: { received, outstanding, contracts: contractSummaries, projects: projectCards },
    };
  }

  private async listForProject(
    actor: TenantContext,
    projectId: string,
    paging: PageQuery,
    table: PaymentTableQuery,
  ) {
    const project = await ProjectModel.findOne({
      _id: toObjectId(projectId, 'projectId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    }).lean();
    if (!project) throw AppError.notFound('Project not found');

    const client = await this.loadClient(actor, String(project.clientId), 'payments.view');
    // Prefer ObjectIds from loaded docs — aggregate() does not cast strings.
    const organizationId = client.organizationId;
    const contract = await ContractModel.findOne({
      _id: project.contractId,
      organizationId,
      clientId: client._id,
      deletedAt: null,
    })
      .select('contractNumber title status currentValue')
      .lean();
    if (!contract) throw AppError.notFound('Contract not found for this project');

    const clientFilter = clientMoney({
      organizationId,
      contractId: contract._id,
      deletedAt: null,
    });
    const partnerFilter = {
      organizationId,
      contractId: contract._id,
      deletedAt: null,
      direction: 'partner',
    };
    const direction = table.direction === 'partner' ? 'partner' : 'client';
    const tableFilter: Record<string, unknown> = { ...(direction === 'partner' ? partnerFilter : clientFilter) };
    if (table.method && (PAYMENT_METHOD_IDS as readonly string[]).includes(table.method)) {
      tableFilter.method = table.method;
    }
    if (direction === 'partner' && table.partnerType && (PARTNER_KINDS as readonly string[]).includes(table.partnerType)) {
      tableFilter.partnerType = table.partnerType;
    }
    if (direction === 'partner' && table.trade && (PARTNER_TRADE_IDS as readonly string[]).includes(table.trade)) {
      tableFilter.trade = table.trade;
    }
    const search = table.q?.trim();
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      tableFilter.$or = [{ note: pattern }, { partnerName: pattern }, { method: pattern }];
    }

    const [page, receivedAgg, paidRows, shares] = await Promise.all([
      paginate(
        PaymentModel.find(tableFilter)
          .populate('contractId', 'contractNumber title status currentValue')
          .populate('recordedByUserId', 'firstName lastName')
          .sort({ paidAt: -1, createdAt: -1 })
          .lean(),
        tableFilter,
        paging,
      ),
      PaymentModel.aggregate<{ received: number }>([
        { $match: clientFilter },
        { $group: { _id: null, received: { $sum: '$amount' } } },
      ]),
      PaymentModel.aggregate<{ _id: Types.ObjectId | null; paid: number }>([
        { $match: partnerFilter },
        { $group: { _id: '$partnerId', paid: { $sum: '$amount' } } },
      ]),
      loadPartnerShares(organizationId, project.services ?? [], project.quoteId),
    ]);

    const receivedCents = toCents(receivedAgg[0]?.received ?? 0);
    const currentCents = toCents(contract.currentValue ?? 0);
    const balanceCents = currentCents - receivedCents;
    const contractSummary = {
      _id: String(contract._id),
      contractNumber: contract.contractNumber ?? '',
      title: contract.title ?? '',
      status: contract.status ?? '',
      currentValue: fromCents(currentCents),
      received: fromCents(receivedCents),
      balance: fromCents(balanceCents),
    };

    const paidByPartner = new Map<string, number>();
    let partnerPaidCents = 0;
    for (const row of paidRows) {
      const cents = toCents(row.paid);
      partnerPaidCents += cents;
      if (row._id) paidByPartner.set(String(row._id), cents);
    }
    const partnerOwedCents = shares.reduce((sum, share) => sum + share.owedCents, 0);
    const people = shares.map((share) => {
      const paid = paidByPartner.get(share.partnerId) ?? 0;
      return {
        partnerId: share.partnerId,
        name: share.name,
        type: share.type,
        trade: share.trade,
        owed: fromCents(share.owedCents),
        paid: fromCents(paid),
        balance: fromCents(Math.max(0, share.owedCents - paid)),
      };
    });

    return {
      ...page,
      items: page.items.map((item) => this.present(item)),
      summary: {
        received: fromCents(receivedCents),
        outstanding: fromCents(Math.max(0, balanceCents)),
        contracts: [contractSummary],
        projects: [
          {
            projectId: String(project._id),
            projectNumber: project.projectNumber,
            projectTitle: project.title,
            projectStatus: project.status,
            contractId: contractSummary._id,
            contractNumber: contractSummary.contractNumber,
            title: contractSummary.title,
            status: contractSummary.status,
            currentValue: contractSummary.currentValue,
            received: contractSummary.received,
            balance: contractSummary.balance,
          },
        ],
        contract: contractSummary,
        partners: {
          owed: fromCents(partnerOwedCents),
          paid: fromCents(partnerPaidCents),
          balance: fromCents(Math.max(0, partnerOwedCents - partnerPaidCents)),
          people,
        },
      },
    };
  }

  async record(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'payments.record');
    const input = recordPaymentSchema.parse(raw);

    let clientId: string;
    let contractId: string;
    let projectId: string | undefined;
    let projectDoc: {
      services?: Array<{
        cost?: number | null;
        partnerId?: unknown;
        partnerName?: string | null;
        serviceId?: unknown;
        name?: string | null;
        sortOrder?: number | null;
      }>;
      quoteId?: unknown;
    } | null = null;

    if (input.projectId) {
      const project = await ProjectModel.findOne({
        _id: toObjectId(input.projectId, 'projectId'),
        organizationId: actor.organizationId,
        deletedAt: null,
      }).lean();
      if (!project) throw AppError.notFound('Project not found');
      clientId = String(project.clientId);
      contractId = String(project.contractId);
      projectId = String(project._id);
      projectDoc = project;
    } else {
      clientId = input.clientId!;
      contractId = input.contractId!;
    }

    const client = await this.loadClient(actor, clientId, 'payments.record');
    const contract = await ContractModel.findOne({
      _id: toObjectId(contractId, 'contractId'),
      organizationId: actor.organizationId,
      clientId: client._id,
      deletedAt: null,
    });
    if (!contract) throw AppError.notFound('Contract not found for this client');
    if (!PAYABLE_STATUSES.includes(contract.status as (typeof PAYABLE_STATUSES)[number])) {
      throw AppError.badRequest('Payments are recorded on signed, active, or closed contracts');
    }

    const amountCents = toCents(input.amount);
    if (amountCents <= 0) throw AppError.badRequest('Amount must be greater than zero');

    const direction = input.direction;
    let partnerSnapshot: {
      partnerId: Types.ObjectId;
      partnerName: string;
      partnerType: 'subcontractor' | 'designer' | 'both';
      trade?: string;
    } | null = null;

    if (direction === 'partner') {
      if (!projectDoc || !projectId) throw AppError.badRequest('Partner payments are recorded on a project');
      const shares = await loadPartnerShares(client.organizationId, projectDoc.services ?? [], projectDoc.quoteId);
      const share = shares.find((item) => item.partnerId === input.partnerId);
      if (!share) {
        throw AppError.badRequest('Choose a partner from the services on this project');
      }
      const paid = await PaymentModel.aggregate<{ paid: number }>([
        {
          $match: {
            organizationId: client.organizationId,
            contractId: contract._id,
            deletedAt: null,
            direction: 'partner',
            partnerId: toObjectId(share.partnerId, 'partnerId'),
          },
        },
        { $group: { _id: null, paid: { $sum: '$amount' } } },
      ]);
      const remainingCents = share.owedCents - toCents(paid[0]?.paid ?? 0);
      if (amountCents > remainingCents) {
        throw AppError.badRequest(
          remainingCents <= 0
            ? `${share.name} has no balance left`
            : `Amount is above the remaining balance of ${fromCents(remainingCents).toFixed(2)}`,
        );
      }
      const requested = input.trade?.trim() || share.trade || '';
      if (requested && !(PARTNER_TRADE_IDS as readonly string[]).includes(requested)) {
        throw AppError.badRequest('Choose a trade from the list');
      }
      partnerSnapshot = {
        partnerId: toObjectId(share.partnerId, 'partnerId'),
        partnerName: share.name,
        partnerType: share.type,
        ...(requested ? { trade: requested } : {}),
      };
    } else {
      const already = await PaymentModel.aggregate<{ received: number }>([
        {
          $match: clientMoney({
            organizationId: client.organizationId,
            contractId: contract._id,
            deletedAt: null,
          }),
        },
        { $group: { _id: null, received: { $sum: '$amount' } } },
      ]);
      const receivedCents = toCents(already[0]?.received ?? 0);
      const remainingCents = toCents(contract.currentValue ?? 0) - receivedCents;
      if (amountCents > remainingCents) {
        throw AppError.badRequest(
          remainingCents <= 0
            ? 'This contract has no balance left'
            : `Amount is above the remaining balance of ${fromCents(remainingCents).toFixed(2)}`,
        );
      }
    }

    const paidAt = parsePaidDay(input.paidAt);
    const note = input.note?.trim() || undefined;
    const payment = await PaymentModel.create({
      organizationId: client.organizationId,
      clientId: client._id,
      contractId: contract._id,
      locationId: contract.locationId,
      projectId: projectId ? toObjectId(projectId, 'projectId') : undefined,
      direction,
      method: input.method,
      amount: fromCents(amountCents),
      paidAt,
      note,
      recordedByUserId: actor.userId,
      ...(partnerSnapshot ?? {}),
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'payments.record',
      resourceType: 'payment',
      resourceId: String(payment._id),
      summary:
        direction === 'partner'
          ? `Recorded a partner payment of ${fromCents(amountCents).toFixed(2)} to ${partnerSnapshot?.partnerName ?? 'a partner'}`
          : `Recorded ${fromCents(amountCents).toFixed(2)} on ${contract.contractNumber}`,
      metadata: {
        clientId: String(client._id),
        contractId: String(contract._id),
        direction,
        method: input.method,
        amount: fromCents(amountCents),
        paidAt: paidAt.toISOString().slice(0, 10),
        ...(note ? { note } : {}),
        ...(projectId ? { projectId } : {}),
        ...(partnerSnapshot
          ? {
              partnerId: String(partnerSnapshot.partnerId),
              partnerName: partnerSnapshot.partnerName,
              partnerType: partnerSnapshot.partnerType,
              ...(partnerSnapshot.trade ? { trade: partnerSnapshot.trade } : {}),
            }
          : {}),
      },
    });

    const saved = await PaymentModel.findById(payment._id)
      .populate('contractId', 'contractNumber title status currentValue')
      .populate('recordedByUserId', 'firstName lastName')
      .lean();
    if (!saved) throw AppError.internal('Payment could not be reloaded');

    if (this.communicationService && direction === 'client') {
      try {
        const project = projectId
          ? await ProjectModel.findById(projectId)
              .select('_id title projectManagerUserId siteSupervisorUserId')
              .lean()
          : await ProjectModel.findOne({
              organizationId: actor.organizationId,
              contractId: contract._id,
              deletedAt: null,
            })
              .select('_id title projectManagerUserId siteSupervisorUserId')
              .lean();
        await this.communicationService.notifyStaff('staff-payment-received', {
          organizationId: actor.organizationId,
          recipientMode: 'project',
          projectId: project ? String(project._id) : projectId,
          projectName: project?.title || contract.title || contract.contractNumber,
          clientId: String(client._id),
          clientName: client.name,
          amount: `$${fromCents(amountCents).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`,
          projectManagerUserId: project?.projectManagerUserId
            ? String(project.projectManagerUserId)
            : null,
          siteSupervisorUserId: project?.siteSupervisorUserId
            ? String(project.siteSupervisorUserId)
            : null,
        });
      } catch (error) {
        console.error('[messages] staff-payment-received failed', error);
      }
    }

    return this.present(saved);
  }

  async void(actor: TenantContext, paymentId: string) {
    this.permissionResolver.requirePermission(actor, 'payments.record');
    const payment = await PaymentModel.findOne({
      _id: toObjectId(paymentId, 'paymentId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!payment) throw AppError.notFound('Payment not found');
    this.permissionResolver.assertResourceAccess(actor, 'payments.record', {
      locationId: String(payment.locationId),
    });

    // Soft-delete only — never mutate amount/date on the original row (audit trail).
    const snapshot = {
      clientId: String(payment.clientId),
      contractId: String(payment.contractId),
      amount: Number(payment.amount),
      paidAt: payment.paidAt instanceof Date ? payment.paidAt.toISOString().slice(0, 10) : String(payment.paidAt),
      note: payment.note || undefined,
      recordedByUserId: payment.recordedByUserId ? String(payment.recordedByUserId) : undefined,
    };
    payment.deletedAt = new Date();
    await payment.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'payments.void',
      resourceType: 'payment',
      resourceId: String(payment._id),
      summary: `Voided a payment of ${snapshot.amount.toFixed(2)} (re-record to correct)`,
      metadata: snapshot,
    });

    return {
      id: String(payment._id),
      deleted: true,
      voided: snapshot,
    };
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

  private present(item: unknown) {
    const row = item as {
      _id: Types.ObjectId;
      amount: number;
      paidAt: Date;
      note?: string;
      createdAt?: Date;
      contractId?:
        | Types.ObjectId
        | {
            _id: Types.ObjectId;
            contractNumber?: string;
            title?: string;
            status?: string;
            currentValue?: number;
          };
      recordedByUserId?: unknown;
      direction?: string;
      method?: string;
      partnerId?: unknown;
      partnerName?: string;
      partnerType?: string;
      trade?: string;
    };
    const contract = row.contractId;
    const contractObject =
      contract && typeof contract === 'object' && 'contractNumber' in contract ? contract : null;
    return {
      _id: String(row._id),
      amount: row.amount,
      paidAt: row.paidAt,
      note: row.note,
      createdAt: row.createdAt,
      contractId: contractObject
        ? {
            _id: String(contractObject._id),
            contractNumber: contractObject.contractNumber,
            title: contractObject.title,
            status: contractObject.status,
            currentValue: contractObject.currentValue,
          }
        : String(contract ?? ''),
      recordedByName: personName(row.recordedByUserId),
      direction: row.direction === 'partner' ? 'partner' : 'client',
      method: row.method || undefined,
      partnerId: row.partnerId ? String(row.partnerId) : undefined,
      partnerName: row.partnerName || undefined,
      partnerType: row.partnerType || undefined,
      trade: row.trade || undefined,
    };
  }
}
