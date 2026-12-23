import { money } from './locationScorecards.js';

/** Monthly recurring revenue: sum of `recurringBilling.amount` for active maintenance contracts. */
export function recurringRevenueByLocation(
  projects: Array<{
    locationId: unknown;
    recurringBilling?: { enabled?: boolean; amount?: number | null };
  }>,
): Map<string, number> {
  const byLocation = new Map<string, number>();
  for (const project of projects) {
    if (!project.recurringBilling?.enabled) continue;
    const amount = Number(project.recurringBilling.amount ?? 0);
    if (amount <= 0) continue;
    const locationId = String(project.locationId);
    byLocation.set(locationId, money((byLocation.get(locationId) ?? 0) + amount));
  }
  return byLocation;
}