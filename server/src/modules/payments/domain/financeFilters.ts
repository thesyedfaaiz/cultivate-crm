import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';

export type FinanceLedgerKind = 'client_in' | 'partner_out' | 'vendor_out';

export type FinanceQuery = {
  from?: string;
  to?: string;
  locationId?: string;
  kind?: string;
  q?: string;
};

function parseDay(value: string, label: string) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (!match) throw AppError.badRequest(`${label} is invalid`);
  return match[1]!;
}

export function parseFinanceDateRange(query: FinanceQuery) {
  if (!query.from && !query.to) return {};
  const from = query.from ? parseDay(query.from, 'From date') : undefined;
  const to = query.to ? parseDay(query.to, 'To date') : undefined;
  if (from && to && from > to) {
    throw AppError.badRequest('From date must be on or before to date');
  }
  const paidAt: Record<string, Date> = {};
  if (from) paidAt.$gte = new Date(`${from}T00:00:00.000Z`);
  if (to) paidAt.$lte = new Date(`${to}T23:59:59.999Z`);
  return { paidAt };
}

export function financeLocationIds(actor: TenantContext, permissionKey: string, requested?: string) {
  const grant = actor.permissions.get(permissionKey);
  if (requested) {
    const locationId = String(requested);
    if (grant && grant.scope === 'location' && actor.locationIds.length > 0) {
      if (!actor.locationIds.includes(locationId)) {
        throw AppError.forbidden('Outside assigned locations');
      }
    }
    return { locationId: new Types.ObjectId(locationId) };
  }
  if (grant && grant.scope === 'location' && actor.locationIds.length > 0) {
    return {
      locationId: { $in: actor.locationIds.map((id) => new Types.ObjectId(id)) },
    };
  }
  return {};
}

export function parseLedgerKindFilter(kind?: string): FinanceLedgerKind[] | null {
  if (!kind || kind === 'all') return null;
  if (kind === 'in') return ['client_in'];
  if (kind === 'out') return ['partner_out', 'vendor_out'];
  if (kind === 'client_in' || kind === 'partner_out' || kind === 'vendor_out') return [kind];
  throw AppError.badRequest('Unknown ledger kind filter');
}