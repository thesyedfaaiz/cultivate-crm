import type { PartnerRole } from '../types/catalog'

/** Same list as the server catalog. Subcontractors can have several trades. */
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
] as const

export type PartnerTradeId = (typeof PARTNER_TRADES)[number]['id']
export type PartnerType = 'subcontractor' | 'designer' | 'both'

const labels = new Map(PARTNER_TRADES.map((trade) => [trade.id, trade.label]))

export function partnerTradeLabel(id: string | undefined | null) {
  if (!id) return ''
  return labels.get(id as PartnerTradeId) ?? id
}

export function partnerTradesLabel(partner: { trades?: string[]; trade?: string | null }) {
  const ids = partner.trades?.length ? partner.trades : partner.trade ? [partner.trade] : []
  return ids.map((id) => partnerTradeLabel(id)).filter(Boolean).join(', ')
}

export function rolesForPartnerType(type: PartnerType): PartnerRole[] {
  if (type === 'both') return ['subcontractor', 'designer']
  return [type]
}

export function partnerTypeFromRoles(roles: readonly string[] | undefined): PartnerType {
  const sub = roles?.includes('subcontractor')
  const design = roles?.includes('designer')
  if (sub && design) return 'both'
  if (design) return 'designer'
  return 'subcontractor'
}

