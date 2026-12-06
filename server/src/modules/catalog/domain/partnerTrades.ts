/** Trades a subcontractor can be filed under. Designers do not use a trade. */
export const PARTNER_TRADES = [
  { id: 'cabinetry', label: 'Cabinetry' },
  { id: 'carpentry', label: 'Carpentry' },
  { id: 'concrete', label: 'Concrete' },
  { id: 'demolition', label: 'Demolition' },
  { id: 'drainage', label: 'Drainage' },
  { id: 'drywall', label: 'Drywall' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'excavation', label: 'Excavation' },
  { id: 'fencing', label: 'Fencing' },
  { id: 'flooring', label: 'Flooring' },
  { id: 'framing', label: 'Framing' },
  { id: 'general', label: 'General contracting' },
  { id: 'hardscape', label: 'Hardscape' },
  { id: 'hvac', label: 'HVAC' },
  { id: 'insulation', label: 'Insulation' },
  { id: 'irrigation', label: 'Irrigation' },
  { id: 'landscaping', label: 'Landscaping' },
  { id: 'lawn', label: 'Lawn and turf' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'masonry', label: 'Masonry' },
  { id: 'painting', label: 'Painting' },
  { id: 'planting', label: 'Planting' },
  { id: 'plumbing', label: 'Plumbing' },
  { id: 'roofing', label: 'Roofing' },
  { id: 'tree', label: 'Tree care' },
  { id: 'windows', label: 'Windows and doors' },
] as const;

export const PARTNER_TRADE_IDS = PARTNER_TRADES.map((trade) => trade.id) as [
  (typeof PARTNER_TRADES)[number]['id'],
  ...(typeof PARTNER_TRADES)[number]['id'][],
];

export type PartnerTradeId = (typeof PARTNER_TRADES)[number]['id'];

const labels = new Map(PARTNER_TRADES.map((trade) => [trade.id, trade.label]));

export function partnerTradeLabel(id: string | undefined | null) {
  if (!id) return '';
  return labels.get(id as PartnerTradeId) ?? id;
}
