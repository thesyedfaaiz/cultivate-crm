import { Types, type PipelineStage } from 'mongoose';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import type { PageQuery } from '../../../shared/http/pagination.js';
import {
  financeEntityMatch,
  financeLocationIds,
  parseFinanceDateRange,
  parseLedgerKindFilter,
  type FinanceLedgerKind,
  type FinanceQuery,
} from '../domain/financeFilters.js';
import { PaymentModel } from '../infrastructure/PaymentModel.js';
import { VendorPaymentModel } from '../infrastructure/VendorPaymentModel.js';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function personName(user: unknown) {
  if (!user || typeof user !== 'object') return null;
  const record = user as { firstName?: string; lastName?: string };
  const name = `${record.firstName ?? ''} ${record.lastName ?? ''}`.trim();
  return name || null;
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type FinanceLedgerRow = {
  _id: string;
  source: 'payment' | 'vendor';
  kind: FinanceLedgerKind;
  flow: 'in' | 'out';
  amount: number;
  paidAt: string;
  method?: string;
  locationId: string;
  locationName?: string;
  counterpartyLabel: string;
  detail?: string;
  clientId?: string;
  contractId?: string;
  projectId?: string;
  partnerId?: string;
  vendorId?: string;
  projectLabel?: string;
  recordedByName?: string | null;
};

export type FinanceCashSummary = {
  cashIn: number;
  cashOutPartner: number;
  cashOutVendor: number;
  cashOut: number;
  netCash: number;
  movementCount: number;
};

export type FinanceSummaryResponse = {
  period: { from?: string; to?: string };
  cash: FinanceCashSummary;
};

export class FinanceService {
  constructor(private readonly permissionResolver: PermissionResolver) {}

  private baseMatch(actor: TenantContext, query: FinanceQuery) {
    return {
      organizationId: new Types.ObjectId(actor.organizationId),
      deletedAt: null,
      ...parseFinanceDateRange(query),
      ...financeLocationIds(actor, 'payments.view', query.locationId),
    };
  }

  private paymentSearch(query: FinanceQuery) {
    const search = query.q?.trim();
    if (!search) return {};
    const pattern = new RegExp(escapeRegex(search), 'i');
    return { $or: [{ note: pattern }, { partnerName: pattern }, { method: pattern }] };
  }

  private vendorSearch(query: FinanceQuery) {
    const search = query.q?.trim();
    if (!search) return {};
    const pattern = new RegExp(escapeRegex(search), 'i');
    return {
      $or: [{ description: pattern }, { vendorName: pattern }, { billNumber: pattern }, { note: pattern }],
    };
  }

  async summary(actor: TenantContext, query: FinanceQuery): Promise<FinanceSummaryResponse> {
    this.permissionResolver.requirePermission(actor, 'payments.view');
    const base = this.baseMatch(actor, query);
    const kinds = parseLedgerKindFilter(query.kind);

    const includeClient = !kinds || kinds.includes('client_in');
    const includePartner = !kinds || kinds.includes('partner_out');
    const entityMatch = financeEntityMatch(query);
    const includeVendor =
      (!kinds || kinds.includes('vendor_out')) && !query.clientId && !query.projectId;

    const [clientAgg, partnerAgg, vendorAgg] = await Promise.all([
      includeClient
        ? PaymentModel.aggregate<{ total: number; count: number }>([
            {
              $match: {
                ...base,
                ...entityMatch,
                ...this.paymentSearch(query),
                direction: { $ne: 'partner' },
              },
            },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      includePartner
        ? PaymentModel.aggregate<{ total: number; count: number }>([
            {
              $match: {
                ...base,
                ...entityMatch,
                ...this.paymentSearch(query),
                direction: 'partner',
              },
            },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      includeVendor
        ? VendorPaymentModel.aggregate<{ total: number; count: number }>([
            { $match: { ...base, ...this.vendorSearch(query) } },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
    ]);

    const cashIn = includeClient ? clientAgg[0]?.total ?? 0 : 0;
    const cashOutPartner = includePartner ? partnerAgg[0]?.total ?? 0 : 0;
    const cashOutVendor = includeVendor ? vendorAgg[0]?.total ?? 0 : 0;
    const cashOut = cashOutPartner + cashOutVendor;
    const movementCount =
      (includeClient ? clientAgg[0]?.count ?? 0 : 0) +
      (includePartner ? partnerAgg[0]?.count ?? 0 : 0) +
      (includeVendor ? vendorAgg[0]?.count ?? 0 : 0);

    return {
      period: { from: query.from, to: query.to },
      cash: {
        cashIn: cents(cashIn),
        cashOutPartner: cents(cashOutPartner),
        cashOutVendor: cents(cashOutVendor),
        cashOut: cents(cashOut),
        netCash: cents(cashIn - cashOut),
        movementCount,
      },
    };
  }

  async ledger(
    actor: TenantContext,
    query: FinanceQuery,
    paging: PageQuery,
  ): Promise<{
    items: FinanceLedgerRow[];
    page: number;
    pageSize: number;
    total: number;
    pageCount: number;
  }> {
    this.permissionResolver.requirePermission(actor, 'payments.view');
    const base = this.baseMatch(actor, query);
    const kinds = parseLedgerKindFilter(query.kind);
    const includeClient = !kinds || kinds.includes('client_in');
    const includePartner = !kinds || kinds.includes('partner_out');
    const entityMatch = financeEntityMatch(query);
    const includeVendor =
      (!kinds || kinds.includes('vendor_out')) && !query.clientId && !query.projectId;

    const skip = (paging.page - 1) * paging.pageSize;
    const limit = paging.pageSize;

    const paymentStages: PipelineStage[] = [];
    if (includeClient || includePartner) {
      const directionMatch =
        includeClient && includePartner
          ? {}
          : includeClient
            ? { direction: { $ne: 'partner' } }
            : { direction: 'partner' };

      paymentStages.push(
        {
          $match: {
            ...base,
            ...entityMatch,
            ...directionMatch,
            ...this.paymentSearch(query),
          },
        },
        {
          $lookup: {
            from: 'clients',
            localField: 'clientId',
            foreignField: '_id',
            as: '_client',
            pipeline: [{ $project: { name: 1 } }],
          },
        },
        {
          $lookup: {
            from: 'projects',
            localField: 'projectId',
            foreignField: '_id',
            as: '_project',
            pipeline: [{ $project: { projectNumber: 1, title: 1 } }],
          },
        },
        {
          $lookup: {
            from: 'locations',
            localField: 'locationId',
            foreignField: '_id',
            as: '_location',
            pipeline: [{ $project: { name: 1 } }],
          },
        },
        {
          $addFields: {
            source: 'payment',
            kind: {
              $cond: [{ $eq: ['$direction', 'partner'] }, 'partner_out', 'client_in'],
            },
            flow: {
              $cond: [{ $eq: ['$direction', 'partner'] }, 'out', 'in'],
            },
            counterpartyLabel: {
              $cond: [
                { $eq: ['$direction', 'partner'] },
                { $ifNull: ['$partnerName', 'Partner'] },
                { $ifNull: [{ $arrayElemAt: ['$_client.name', 0] }, 'Client'] },
              ],
            },
            detail: { $ifNull: ['$note', ''] },
            locationName: { $arrayElemAt: ['$_location.name', 0] },
            projectLabel: {
              $let: {
                vars: { p: { $arrayElemAt: ['$_project', 0] } },
                in: {
                  $cond: [
                    { $ne: [{ $ifNull: ['$$p', null] }, null] },
                    {
                      $trim: {
                        input: {
                          $concat: [
                            { $ifNull: ['$$p.projectNumber', ''] },
                            ' — ',
                            { $ifNull: ['$$p.title', ''] },
                          ],
                        },
                      },
                    },
                    '',
                  ],
                },
              },
            },
          },
        },
        {
          $project: {
            _id: 1,
            source: 1,
            kind: 1,
            flow: 1,
            amount: 1,
            paidAt: 1,
            method: 1,
            locationId: 1,
            locationName: 1,
            counterpartyLabel: 1,
            detail: 1,
            clientId: 1,
            contractId: 1,
            projectId: 1,
            partnerId: 1,
            vendorId: { $literal: null },
            projectLabel: 1,
            recordedByUserId: 1,
          },
        },
      );
    }

    const vendorUnionStages: PipelineStage.UnionWithPipelineStage[] = [
      { $match: { ...base, ...this.vendorSearch(query) } },
      {
        $addFields: {
          source: 'vendor',
          kind: 'vendor_out',
          flow: 'out',
          counterpartyLabel: '$vendorName',
          detail: '$description',
          projectLabel: '',
          partnerId: null,
          clientId: null,
          contractId: null,
          projectId: null,
        },
      },
      {
        $project: {
          _id: 1,
          source: 1,
          kind: 1,
          flow: 1,
          amount: 1,
          paidAt: 1,
          method: 1,
          locationId: 1,
          locationName: 1,
          counterpartyLabel: 1,
          detail: 1,
          vendorId: 1,
          projectLabel: 1,
          recordedByUserId: 1,
          clientId: 1,
          contractId: 1,
          projectId: 1,
          partnerId: 1,
        },
      },
    ];

    const pipeline: PipelineStage[] = [];
    const paymentsIncluded = includeClient || includePartner;

    if (paymentsIncluded) {
      pipeline.push(...paymentStages);
      if (includeVendor) {
        pipeline.push({
          $unionWith: {
            coll: VendorPaymentModel.collection.name,
            pipeline: vendorUnionStages,
          },
        });
      }
    } else if (includeVendor) {
      pipeline.push(...vendorUnionStages);
    } else {
      return {
        items: [],
        page: paging.page,
        pageSize: paging.pageSize,
        total: 0,
        pageCount: 1,
      };
    }

    pipeline.push(
      {
        $lookup: {
          from: 'users',
          localField: 'recordedByUserId',
          foreignField: '_id',
          as: '_recorder',
          pipeline: [{ $project: { firstName: 1, lastName: 1 } }],
        },
      },
      {
        $addFields: {
          recordedByName: {
            $let: {
              vars: { u: { $arrayElemAt: ['$_recorder', 0] } },
              in: {
                $trim: {
                  input: {
                    $concat: [
                      { $ifNull: ['$$u.firstName', ''] },
                      ' ',
                      { $ifNull: ['$$u.lastName', ''] },
                    ],
                  },
                },
              },
            },
          },
        },
      },
      { $sort: { paidAt: -1, _id: -1 } },
      {
        $facet: {
          meta: [{ $count: 'total' }],
          items: [{ $skip: skip }, { $limit: limit }],
        },
      },
    );

    const sourceModel = paymentsIncluded ? PaymentModel : VendorPaymentModel;
    const [result] = await sourceModel.aggregate<{
      meta: Array<{ total: number }>;
      items: Array<Record<string, unknown>>;
    }>(pipeline);

    const total = result?.meta[0]?.total ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / paging.pageSize));
    const items = (result?.items ?? []).map((row) => this.presentLedgerRow(row));

    return {
      items,
      page: paging.page,
      pageSize: paging.pageSize,
      total,
      pageCount,
    };
  }

  private presentLedgerRow(row: Record<string, unknown>): FinanceLedgerRow {
    return {
      _id: String(row._id),
      source: row.source === 'vendor' ? 'vendor' : 'payment',
      kind: String(row.kind) as FinanceLedgerKind,
      flow: row.flow === 'out' ? 'out' : 'in',
      amount: Number(row.amount),
      paidAt:
        row.paidAt instanceof Date
          ? row.paidAt.toISOString()
          : String(row.paidAt ?? ''),
      method: row.method ? String(row.method) : undefined,
      locationId: String(row.locationId),
      locationName: row.locationName ? String(row.locationName) : undefined,
      counterpartyLabel: String(row.counterpartyLabel ?? ''),
      detail: row.detail ? String(row.detail) : undefined,
      clientId: row.clientId ? String(row.clientId) : undefined,
      contractId: row.contractId ? String(row.contractId) : undefined,
      projectId: row.projectId ? String(row.projectId) : undefined,
      partnerId: row.partnerId ? String(row.partnerId) : undefined,
      vendorId: row.vendorId ? String(row.vendorId) : undefined,
      projectLabel: row.projectLabel ? String(row.projectLabel) : undefined,
      recordedByName: row.recordedByName ? String(row.recordedByName) : null,
    };
  }
}