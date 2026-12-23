import { Types } from 'mongoose';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { LocationModel } from '../../organization/infrastructure/LocationModel.js';
import { PaymentModel } from '../../payments/infrastructure/PaymentModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import {
  addFinancialTotals,
  addOperationalCounts,
  emptyFinancialTotals,
  emptyOperationalCounts,
  money,
  outstandingByLocation,
  PAYABLE_CONTRACT_STATUSES,
  projectHealthBucket,
  toCents,
  type FinancialTotals,
  type OperationalCounts,
} from '../domain/locationScorecards.js';
import { openEconomicsByLocation } from '../domain/openProjectEconomics.js';
import { recurringRevenueByLocation } from '../domain/recurringRevenueByLocation.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { parseFinanceDateRange } from '../../payments/domain/financeFilters.js';

export type LocationScorecardsQuery = {
  locationId?: string;
  from?: string;
  to?: string;
};

export type LocationScorecardFinancials = FinancialTotals;

export type LocationScorecardRow = {
  locationId: string;
  name: string;
  code?: string;
} & OperationalCounts & {
    financials?: LocationScorecardFinancials;
  };

export type LocationScorecardsResponse = {
  period?: { from?: string; to?: string };
  locations: LocationScorecardRow[];
  totals: OperationalCounts & { financials?: LocationScorecardFinancials };
};

export class LocationScorecardService {
  constructor(private readonly permissionResolver: PermissionResolver) {}

  private visibleLocationObjectIds(actor: TenantContext) {
    const grant = actor.permissions.get('projects.view');
    if (grant?.scope === 'location' && actor.locationIds.length > 0) {
      return actor.locationIds.map((id) => new Types.ObjectId(id));
    }
    return null;
  }

  private locationIdFilter(actor: TenantContext, requestedLocationId?: string) {
    if (requestedLocationId) {
      if (!Types.ObjectId.isValid(requestedLocationId)) {
        throw AppError.badRequest('Branch filter is invalid');
      }
      const grant = actor.permissions.get('projects.view');
      if (grant?.scope === 'location' && actor.locationIds.length > 0) {
        if (!actor.locationIds.includes(requestedLocationId)) {
          throw AppError.forbidden('Outside assigned locations');
        }
      }
      return { locationId: new Types.ObjectId(requestedLocationId) };
    }
    const ids = this.visibleLocationObjectIds(actor);
    return ids ? { locationId: { $in: ids } } : {};
  }

  async locationScorecards(
    actor: TenantContext,
    query: LocationScorecardsQuery = {},
  ): Promise<LocationScorecardsResponse> {
    this.permissionResolver.requirePermission(actor, 'dashboard.analytical');
    const includeFinancials = this.permissionResolver.hasPermission(actor, 'financials.view');

    const orgId = actor.organizationId;
    const recordLocationFilter = this.locationIdFilter(actor, query.locationId);
    const locationMatch: Record<string, unknown> = {
      organizationId: actor.organizationId,
      deletedAt: null,
    };
    if (query.locationId) {
      if (!Types.ObjectId.isValid(query.locationId)) {
        throw AppError.badRequest('Branch filter is invalid');
      }
      locationMatch._id = new Types.ObjectId(query.locationId);
    } else {
      const visibleIds = this.visibleLocationObjectIds(actor);
      if (visibleIds) {
        locationMatch._id = { $in: visibleIds };
      }
    }

    const locations = await LocationModel.find(locationMatch)
      .select('name code')
      .sort({ isPrimary: -1, name: 1 })
      .lean();

    const locationMeta = new Map(
      locations.map((row) => [
        String(row._id),
        { name: row.name, code: row.code ?? undefined },
      ]),
    );

    const projectMatch: Record<string, unknown> = {
      organizationId: orgId,
      deletedAt: null,
      status: { $in: ['active', 'on_hold'] },
      ...recordLocationFilter,
    };

    const activeProjects = await ProjectModel.find(projectMatch)
      .select('locationId status scheduleStatus')
      .lean<Array<{ locationId: Types.ObjectId; status?: string; scheduleStatus?: string }>>();

    const operationalByLocation = new Map<string, OperationalCounts>();
    for (const project of activeProjects) {
      const locationId = String(project.locationId);
      if (!locationMeta.has(locationId)) continue;
      const bucket = operationalByLocation.get(locationId) ?? emptyOperationalCounts();
      bucket.activeProjects += 1;
      const health = projectHealthBucket(project);
      if (health === 'on_track') bucket.onTrack += 1;
      else if (health === 'attention') bucket.attention += 1;
      else bucket.atRisk += 1;
      operationalByLocation.set(locationId, bucket);
    }

    let financialByLocation = new Map<string, FinancialTotals>();
    if (includeFinancials) {
      this.permissionResolver.requirePermission(actor, 'payments.view');
      financialByLocation = await this.loadFinancialByLocation(actor, orgId, query, recordLocationFilter);
    }

    const rows: LocationScorecardRow[] = [];
    const totalsOperational = emptyOperationalCounts();
    const totalsFinancial = emptyFinancialTotals();

    for (const [locationId, meta] of locationMeta) {
      const operational = operationalByLocation.get(locationId) ?? emptyOperationalCounts();
      addOperationalCounts(totalsOperational, operational);
      const row: LocationScorecardRow = {
        locationId,
        name: meta.name,
        code: meta.code,
        ...operational,
      };
      if (includeFinancials) {
        const financial = financialByLocation.get(locationId) ?? emptyFinancialTotals();
        row.financials = financial;
        addFinancialTotals(totalsFinancial, financial);
      }
      rows.push(row);
    }

    rows.sort((a, b) => a.name.localeCompare(b.name));

    const totals: LocationScorecardsResponse['totals'] = { ...totalsOperational };
    if (includeFinancials) {
      totals.financials = {
        contractValue: money(totalsFinancial.contractValue),
        received: money(totalsFinancial.received),
        outstanding: money(totalsFinancial.outstanding),
        openRevenue: money(totalsFinancial.openRevenue),
        expectedProfit: money(totalsFinancial.expectedProfit),
        monthlyRecurringRevenue: money(totalsFinancial.monthlyRecurringRevenue),
      };
    }

    const response: LocationScorecardsResponse = { locations: rows, totals };
    if (query.from || query.to) {
      response.period = { from: query.from, to: query.to };
    }
    return response;
  }

  private async loadFinancialByLocation(
    actor: TenantContext,
    orgId: string,
    query: LocationScorecardsQuery,
    locationFilter: Record<string, unknown>,
  ) {
    const paymentDateMatch = parseFinanceDateRange(query);
    const contractMatch = {
      organizationId: orgId,
      deletedAt: null,
      status: { $in: PAYABLE_CONTRACT_STATUSES },
      ...locationFilter,
    };

    const [contracts, receivedByLocationAgg, receivedByContractAgg, openProjects, recurringProjects] =
      await Promise.all([
      ContractModel.find(contractMatch).select('_id locationId currentValue').lean(),
      PaymentModel.aggregate<{ _id: Types.ObjectId; total: number }>([
        {
          $match: {
            organizationId: orgId,
            deletedAt: null,
            direction: { $ne: 'partner' },
            ...locationFilter,
            ...paymentDateMatch,
          },
        },
        { $group: { _id: '$locationId', total: { $sum: '$amount' } } },
      ]),
      PaymentModel.aggregate<{ _id: Types.ObjectId; total: number }>([
        {
          $match: {
            organizationId: orgId,
            deletedAt: null,
            direction: { $ne: 'partner' },
            ...locationFilter,
          },
        },
        { $group: { _id: '$contractId', total: { $sum: '$amount' } } },
      ]),
      ProjectModel.find({
        organizationId: orgId,
        deletedAt: null,
        status: { $ne: 'done' },
        ...locationFilter,
      })
        .select('locationId status budget services quoteId')
        .populate('quoteId', 'subtotal totalDiscount totalCost totalMargin')
        .lean(),
      ProjectModel.find({
        organizationId: orgId,
        deletedAt: null,
        status: { $in: ['active', 'on_hold'] },
        'recurringBilling.enabled': true,
        ...locationFilter,
      })
        .select('locationId recurringBilling.enabled recurringBilling.amount')
        .lean(),
    ]);

    const contractValueByLocation = new Map<string, number>();
    for (const contract of contracts) {
      const locationId = String(contract.locationId);
      contractValueByLocation.set(
        locationId,
        (contractValueByLocation.get(locationId) ?? 0) + Number(contract.currentValue ?? 0),
      );
    }

    const receivedByLocation = new Map<string, number>();
    for (const row of receivedByLocationAgg) {
      receivedByLocation.set(String(row._id), money(row.total));
    }

    const receivedByContractCents = new Map<string, number>();
    for (const row of receivedByContractAgg) {
      receivedByContractCents.set(String(row._id), toCents(row.total));
    }

    const outstandingMap = outstandingByLocation(contracts, receivedByContractCents);
    const openEconomicsMap = openEconomicsByLocation(openProjects as never);
    const mrrMap = recurringRevenueByLocation(recurringProjects as never);

    const map = new Map<string, FinancialTotals>();
    const locationIds = new Set<string>([
      ...contractValueByLocation.keys(),
      ...receivedByLocation.keys(),
      ...outstandingMap.keys(),
      ...openEconomicsMap.keys(),
      ...mrrMap.keys(),
    ]);

    for (const locationId of locationIds) {
      const open = openEconomicsMap.get(locationId);
      map.set(locationId, {
        contractValue: money(contractValueByLocation.get(locationId) ?? 0),
        received: money(receivedByLocation.get(locationId) ?? 0),
        outstanding: money(outstandingMap.get(locationId) ?? 0),
        openRevenue: open?.openRevenue ?? 0,
        expectedProfit: open?.expectedProfit ?? 0,
        monthlyRecurringRevenue: mrrMap.get(locationId) ?? 0,
      });
    }

    return map;
  }
}