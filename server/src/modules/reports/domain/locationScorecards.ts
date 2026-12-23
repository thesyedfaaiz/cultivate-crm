/** Pure helpers for location scorecards. Keep health mapping in sync with client `portfolioFromProjects`. */

export const PAYABLE_CONTRACT_STATUSES = ['signed', 'active', 'closed'] as const;

export type ProjectHealthBucket = 'on_track' | 'attention' | 'at_risk';

export type OperationalCounts = {
  activeProjects: number;
  onTrack: number;
  attention: number;
  atRisk: number;
};

export type FinancialTotals = {
  contractValue: number;
  received: number;
  outstanding: number;
  openRevenue: number;
  expectedProfit: number;
  /** Sum of monthly recurring billing on active maintenance projects. */
  monthlyRecurringRevenue: number;
};

export function projectHealthBucket(input: {
  status?: string | null;
  scheduleStatus?: string | null;
}): ProjectHealthBucket {
  if (input.scheduleStatus === 'delayed' || input.status === 'on_hold') return 'at_risk';
  if (input.scheduleStatus === 'at_risk') return 'attention';
  return 'on_track';
}

export function emptyOperationalCounts(): OperationalCounts {
  return { activeProjects: 0, onTrack: 0, attention: 0, atRisk: 0 };
}

export function emptyFinancialTotals(): FinancialTotals {
  return {
    contractValue: 0,
    received: 0,
    outstanding: 0,
    openRevenue: 0,
    expectedProfit: 0,
    monthlyRecurringRevenue: 0,
  };
}

export function addOperationalCounts(target: OperationalCounts, next: OperationalCounts) {
  target.activeProjects += next.activeProjects;
  target.onTrack += next.onTrack;
  target.attention += next.attention;
  target.atRisk += next.atRisk;
}

export function addFinancialTotals(target: FinancialTotals, next: FinancialTotals) {
  target.contractValue += next.contractValue;
  target.received += next.received;
  target.outstanding += next.outstanding;
  target.openRevenue += next.openRevenue;
  target.expectedProfit += next.expectedProfit;
  target.monthlyRecurringRevenue += next.monthlyRecurringRevenue;
}

export function toCents(value: number) {
  return Math.round(Number(value) * 100);
}

export function fromCents(cents: number) {
  return cents / 100;
}

export function money(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Per contract outstanding, then summed by location id string. */
export function outstandingByLocation(
  contracts: Array<{ _id: unknown; locationId: unknown; currentValue?: number | null }>,
  receivedByContractCents: Map<string, number>,
): Map<string, number> {
  const byLocationCents = new Map<string, number>();
  for (const contract of contracts) {
    const contractId = String(contract._id);
    const locationId = String(contract.locationId);
    const currentCents = toCents(contract.currentValue ?? 0);
    const receivedCents = receivedByContractCents.get(contractId) ?? 0;
    const balanceCents = Math.max(0, currentCents - receivedCents);
    if (balanceCents <= 0) continue;
    byLocationCents.set(locationId, (byLocationCents.get(locationId) ?? 0) + balanceCents);
  }
  const result = new Map<string, number>();
  for (const [locationId, cents] of byLocationCents) {
    result.set(locationId, fromCents(cents));
  }
  return result;
}