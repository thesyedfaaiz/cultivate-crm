import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError } from '../../../shared/errors/AppError.js';
import { paginate, type PageQuery } from '../../../shared/http/pagination.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AuditService } from '../../audit/application/AuditService.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { PaymentModel } from '../infrastructure/PaymentModel.js';

const PAYABLE_STATUSES = ['signed', 'active', 'closed'] as const;

const recordPaymentSchema = z.object({
  clientId: z.string().min(1),
  contractId: z.string().min(1),
  amount: z.number().positive().max(100_000_000),
  paidAt: z.string().min(8),
  note: z.string().max(500).optional(),
});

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

export class PaymentService {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly auditService: AuditService,
  ) {}

  async list(actor: TenantContext, clientId: string, paging: PageQuery) {
    this.permissionResolver.requirePermission(actor, 'payments.view');
    const client = await this.loadClient(actor, clientId, 'payments.view');

    const filter = {
      organizationId: actor.organizationId,
      clientId: client._id,
      deletedAt: null,
    };

    const [page, receivedByContract, contracts] = await Promise.all([
      paginate(
        PaymentModel.find(filter)
          .populate('contractId', 'contractNumber title status currentValue')
          .populate('recordedByUserId', 'firstName lastName')
          .sort({ paidAt: -1, createdAt: -1 })
          .lean(),
        filter,
        paging,
      ),
      PaymentModel.aggregate<{ _id: Types.ObjectId; received: number }>([
        { $match: { ...filter, organizationId: client.organizationId, clientId: client._id } },
        { $group: { _id: '$contractId', received: { $sum: '$amount' } } },
      ]),
      ContractModel.find({
        organizationId: actor.organizationId,
        clientId: client._id,
        deletedAt: null,
        status: { $in: PAYABLE_STATUSES },
      })
        .select('contractNumber title status currentValue')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const receivedCents = new Map<string, number>();
    for (const row of receivedByContract) {
      receivedCents.set(String(row._id), toCents(row.received));
    }

    const contractSummaries = contracts.map((contract) => {
      const currentCents = toCents(contract.currentValue ?? 0);
      const got = receivedCents.get(String(contract._id)) ?? 0;
      return {
        _id: String(contract._id),
        contractNumber: contract.contractNumber,
        title: contract.title,
        status: contract.status,
        currentValue: fromCents(currentCents),
        received: fromCents(got),
        balance: fromCents(currentCents - got),
      };
    });

    const received = fromCents([...receivedCents.values()].reduce((sum, value) => sum + value, 0));
    const outstanding = fromCents(
      contractSummaries.reduce((sum, contract) => sum + Math.max(0, toCents(contract.balance)), 0),
    );

    return {
      ...page,
      items: page.items.map((item) => this.present(item)),
      summary: { received, outstanding, contracts: contractSummaries },
    };
  }

  async record(actor: TenantContext, raw: unknown) {
    this.permissionResolver.requirePermission(actor, 'payments.record');
    const input = recordPaymentSchema.parse(raw);
    const client = await this.loadClient(actor, input.clientId, 'payments.record');
    const contract = await ContractModel.findOne({
      _id: toObjectId(input.contractId, 'contractId'),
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

    const already = await PaymentModel.aggregate<{ received: number }>([
      {
        $match: {
          organizationId: client.organizationId,
          contractId: contract._id,
          deletedAt: null,
        },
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

    const payment = await PaymentModel.create({
      organizationId: actor.organizationId,
      clientId: client._id,
      contractId: contract._id,
      locationId: contract.locationId,
      amount: fromCents(amountCents),
      paidAt: parsePaidDay(input.paidAt),
      note: input.note?.trim() || undefined,
      recordedByUserId: actor.userId,
    });

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'payments.record',
      resourceType: 'payment',
      resourceId: String(payment._id),
      summary: `Recorded ${fromCents(amountCents).toFixed(2)} on ${contract.contractNumber}`,
      metadata: { clientId: String(client._id), contractId: String(contract._id) },
    });

    const saved = await PaymentModel.findById(payment._id)
      .populate('contractId', 'contractNumber title status currentValue')
      .populate('recordedByUserId', 'firstName lastName')
      .lean();
    if (!saved) throw AppError.internal('Payment could not be reloaded');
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

    payment.deletedAt = new Date();
    await payment.save();

    await this.auditService.record({
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      action: 'payments.void',
      resourceType: 'payment',
      resourceId: String(payment._id),
      summary: `Voided a payment of ${Number(payment.amount).toFixed(2)}`,
      metadata: { clientId: String(payment.clientId), contractId: String(payment.contractId) },
    });

    return { id: String(payment._id), deleted: true };
  }

  private async loadClient(actor: TenantContext, clientId: string, permissionKey: string) {
    const client = await ClientModel.findOne({
      _id: toObjectId(clientId, 'clientId'),
      organizationId: actor.organizationId,
      deletedAt: null,
    });
    if (!client) throw AppError.notFound('Client not found');
    this.permissionResolver.assertResourceAccess(actor, permissionKey, {
      locationId: String(client.locationId),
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
    };
  }
}
