import { Types } from 'mongoose';
import { PartnerModel } from '../../catalog/infrastructure/PartnerModel.js';
import { QuoteModel } from '../../quotes/infrastructure/QuoteModel.js';
import { mergeQuotePartners, type ServicePartnerSource } from '../../projects/domain/servicePartners.js';

export type PartnerKind = 'subcontractor' | 'designer' | 'both';

export interface PartnerShare {
  partnerId: string;
  name: string;
  type: PartnerKind;
  /** Catalog trade. The payment stores its own copy so later edits do not rewrite history. */
  trade: string;
  owedCents: number;
}

function idOf(value: unknown) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String((value as { _id: unknown })._id);
  }
  return String(value);
}

function kindFromRoles(roles: readonly string[] | undefined): PartnerKind {
  const sub = roles?.includes('subcontractor');
  const design = roles?.includes('designer');
  if (sub && design) return 'both';
  if (design) return 'designer';
  return 'subcontractor';
}

/**
 * Agreed partner cost for this project: each service's expected cost, grouped by the
 * partner chosen on that quote line. $0 until at least one line has a partner.
 */
export async function loadPartnerShares(
  organizationId: Types.ObjectId | string,
  services: ServicePartnerSource[],
  quoteId?: unknown,
): Promise<PartnerShare[]> {
  let rows = services;
  if (services.some((service) => !idOf(service.partnerId)) && quoteId) {
    const quote = await QuoteModel.findOne({ _id: quoteId, organizationId }).select('lines').lean();
    if (quote?.lines?.length) rows = mergeQuotePartners(services, quote.lines);
  }

  const totals = new Map<string, { name: string; cents: number }>();
  for (const service of rows) {
    const partnerId = idOf(service.partnerId);
    if (!partnerId || !Types.ObjectId.isValid(partnerId)) continue;
    const current = totals.get(partnerId) ?? { name: service.partnerName ?? '', cents: 0 };
    current.cents += Math.round(Math.max(0, Number(service.cost) || 0) * 100);
    if (service.partnerName) current.name = service.partnerName;
    totals.set(partnerId, current);
  }
  if (totals.size === 0) return [];

  const partners = await PartnerModel.find({
    organizationId,
    _id: { $in: [...totals.keys()] },
  })
    .select('name roles trade')
    .lean();
  const byId = new Map(partners.map((partner) => [String(partner._id), partner]));

  return [...totals.entries()]
    .map(([partnerId, value]) => {
      const partner = byId.get(partnerId);
      return {
        partnerId,
        name: partner?.name || value.name || 'Partner',
        type: kindFromRoles(partner?.roles),
        trade: partner?.trade ?? '',
        owedCents: value.cents,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
