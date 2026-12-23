/**
 * Open-project revenue and expected profit by location.
 * Keep in sync with client `commandCenter.ts` (`quoteEconomics` / `profitCostAnalysis`).
 */
import { money } from './locationScorecards.js';

type ServiceRow = {
  cost?: number | null;
  actualCost?: number | null;
  stages?: Array<{ status?: string | null }> | null;
};

type QuoteRow = {
  subtotal?: number | null;
  totalDiscount?: number | null;
  totalCost?: number | null;
  totalMargin?: number | null;
};

export type OpenProjectRow = {
  locationId: unknown;
  status?: string | null;
  budget?: number | null;
  services?: ServiceRow[] | null;
  quoteId?: QuoteRow | string | null;
};

function serviceIsComplete(service: ServiceRow) {
  const stages = service.stages ?? [];
  return stages.length > 0 && stages.every((stage) => stage.status === 'done');
}

function serviceHasActualCost(service: ServiceRow) {
  return service.actualCost !== undefined && service.actualCost !== null;
}

function projectCostSummary(project: Pick<OpenProjectRow, 'services' | 'budget'>) {
  const services = project.services ?? [];
  const expected =
    services.reduce((sum, service) => sum + Math.max(0, service.cost || 0), 0) || project.budget || 0;
  const withActual = services.filter((service) => serviceHasActualCost(service));
  const actual = withActual.reduce((sum, service) => sum + Math.max(0, Number(service.actualCost) || 0), 0);
  const stagedServices = services.filter((service) => (service.stages?.length ?? 0) > 0);
  const allStagedRecorded =
    stagedServices.length > 0 && stagedServices.every((service) => serviceHasActualCost(service));
  return { expected, actual, allStagedRecorded };
}

function quoteEconomics(project: OpenProjectRow) {
  const quote = project.quoteId;
  if (!quote || typeof quote === 'string') return null;
  const summary = projectCostSummary(project);
  const hasCost =
    typeof quote.totalCost === 'number' ||
    (project.services ?? []).some((service) => typeof service.cost === 'number') ||
    typeof project.budget === 'number';
  if (!hasCost) return null;
  const expectedCost = typeof quote.totalCost === 'number' ? quote.totalCost : summary.expected;
  const margin = typeof quote.totalMargin === 'number' ? quote.totalMargin : undefined;
  if (typeof quote.subtotal === 'number') {
    const sell = quote.subtotal - (quote.totalDiscount ?? 0);
    return {
      sell,
      profit: margin ?? sell - expectedCost,
    };
  }
  if (margin !== undefined) {
    return {
      sell: margin + expectedCost,
      profit: margin,
    };
  }
  return null;
}

export function openEconomicsByLocation(projects: OpenProjectRow[]): Map<string, { openRevenue: number; expectedProfit: number }> {
  const map = new Map<string, { openRevenue: number; expectedProfit: number }>();
  for (const project of projects) {
    if (project.status === 'done') continue;
    const row = quoteEconomics(project);
    if (!row) continue;
    const locationId = String(project.locationId);
    const current = map.get(locationId) ?? { openRevenue: 0, expectedProfit: 0 };
    current.openRevenue += row.sell;
    current.expectedProfit += row.profit;
    map.set(locationId, current);
  }
  for (const [locationId, values] of map) {
    map.set(locationId, {
      openRevenue: money(values.openRevenue),
      expectedProfit: money(values.expectedProfit),
    });
  }
  return map;
}