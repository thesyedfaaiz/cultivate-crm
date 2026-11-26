import type { ClientRecord } from './client'
import type { ProjectSubtypeId, WorkTypeId } from '../lib/workCatalog'

export type QuoteStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'expired'

export type QuoteLineKind = 'simple' | 'material' | 'custom'

export interface QuoteLineMaterial {
  materialId?: string
  materialName: string
  qtyPerUnit: number
  materialUnit?: string
  wastagePercent?: number
  materialQty?: number
  rate: number
  cost?: number
  rateSource?: 'manual' | 'vendor'
  vendorId?: string
  vendorName?: string
  rateUpdatedAt?: string
  stock?: number
  added?: boolean
}

export interface QuoteLineExtra {
  label: string
  amount: number
  source?: 'manual' | 'freight'
  vendorId?: string
}

export interface QuoteLine {
  _id?: string
  kind: QuoteLineKind
  serviceId?: string
  name: string
  description?: string
  unit: string
  quantity: number
  unitCost: number
  unitSell: number
  materials: QuoteLineMaterial[]
  materialsCost: number
  labourCost: number
  extras: QuoteLineExtra[]
  extrasTotal: number
  overheadPercent: number
  overheadAmount: number
  lineCost: number
  discountType: 'none' | 'percent' | 'amount'
  discountValue: number
  discountAmount: number
  sellBeforeDiscount: number
  lineSell: number
  marginAmount: number
  /** Realized profit % on cost: (sell − cost) ÷ cost. */
  marginPercent: number
  /** Margin % on sell: (sell − cost) ÷ sell. */
  marginOnSellPercent?: number
  /** Requested target markup % when priced by markup. */
  targetMarkupPercent?: number
  lowMargin: boolean
  clientLabel?: string
  clientScope?: string
  // builder-only fields
  marginMode?: 'margin_percent' | 'margin_amount' | 'sell'
  marginPercentInput?: number
  sellTotalInput?: number
}

/** Profit % on cost (markup). Prefer live cost/sell so old quotes recover the real markup. */
export function profitOnCostPercent(cost: number, sell: number) {
  if (!(cost > 0)) return 0
  return Number((((sell - cost) / cost) * 100).toFixed(2))
}

/** Margin % on sell. */
export function marginOnSellPercent(cost: number, sell: number) {
  if (!(sell > 0)) return 0
  return Number((((sell - cost) / sell) * 100).toFixed(2))
}

/** Preferred Target markup input: stored target, then builder input, then derived from cost/sell. */
export function targetMarkupFromLine(
  line: Pick<
    QuoteLine,
    'lineCost' | 'lineSell' | 'marginPercent' | 'marginPercentInput' | 'targetMarkupPercent'
  >,
) {
  if (typeof line.targetMarkupPercent === 'number' && Number.isFinite(line.targetMarkupPercent)) {
    return line.targetMarkupPercent
  }
  if (typeof line.marginPercentInput === 'number' && Number.isFinite(line.marginPercentInput)) {
    return line.marginPercentInput
  }
  if (line.lineCost > 0 && line.lineSell > 0) {
    return profitOnCostPercent(line.lineCost, line.lineSell)
  }
  return line.marginPercent || 40
}

/** Quote-level profit % on cost from stored totals (works for older quotes too). */
export function quoteProfitOnCostPercent(quote: {
  totalCost?: number
  totalMargin?: number
  averageMarginPercent?: number
}) {
  const cost = Number(quote.totalCost || 0)
  const margin = Number(quote.totalMargin || 0)
  if (cost > 0) return Number(((margin / cost) * 100).toFixed(2))
  return Number(quote.averageMarginPercent || 0)
}

export interface QuoteRecord {
  _id: string
  quoteNumber: string
  title: string
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
  status: QuoteStatus
  quoteDate?: string
  validUntil?: string
  clientId: ClientRecord | string
  locationId: { _id: string; name: string } | string
  lines: QuoteLine[]
  taxPercent: number
  taxAmount: number
  subtotal: number
  totalDiscount: number
  totalCost: number
  totalMargin: number
  averageMarginPercent: number
  grandTotal: number
  needsApproval: boolean
  designAvailable?: boolean
  notes?: string
  terms?: string
  createdAt?: string
  updatedAt?: string
}

export interface QuotePreview {
  subtotal: number
  totalDiscount: number
  totalCost: number
  totalMargin: number
  taxAmount: number
  grandTotal: number
  averageMarginPercent: number
  needsApproval: boolean
  lines: QuoteLine[]
}

export interface QuoteSettings {
  taxPercent: number
  overheadPercent: number
  minMarginPercent: number
  quoteValidityDays: number
  defaultPaymentTerms: string
  defaultWastagePercent: number
  rateStaleDays: number
}

export const QUOTE_STATUS_OPTIONS: Array<{ value: QuoteStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'pending_approval', label: 'Needs approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'Declined' },
  { value: 'expired', label: 'Expired' },
]

export function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0)
}

export function emptyQuoteLine(kind: QuoteLineKind = 'simple'): QuoteLine {
  const usesExplicitSell = kind === 'simple' || kind === 'custom'
  return {
    kind,
    name: '',
    description: '',
    unit: 'SF',
    quantity: 1,
    unitCost: 0,
    unitSell: 0,
    materials: [],
    materialsCost: 0,
    labourCost: 0,
    extras: [],
    extrasTotal: 0,
    overheadPercent: 10,
    overheadAmount: 0,
    lineCost: 0,
    discountType: 'none',
    discountValue: 0,
    discountAmount: 0,
    sellBeforeDiscount: 0,
    lineSell: 0,
    marginAmount: 0,
    marginPercent: 0,
    marginOnSellPercent: 0,
    lowMargin: false,
    marginMode: usesExplicitSell ? 'sell' : 'margin_percent',
    marginPercentInput: usesExplicitSell ? undefined : 40,
    sellTotalInput: usesExplicitSell ? 0 : undefined,
  }
}

export function quoteClientName(quote: QuoteRecord) {
  if (typeof quote.clientId === 'string') return '—'
  return quote.clientId?.name ?? '—'
}

export function toQuotePayload(quote: {
  clientId: string
  locationId: string
  title: string
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
  quoteDate?: string
  validUntil?: string
  taxPercent: number
  notes?: string
  terms?: string
  status?: QuoteStatus
  designAvailable?: boolean
  lines: QuoteLine[]
}) {
  return {
    clientId: quote.clientId,
    locationId: quote.locationId,
    title: quote.title,
    workType: quote.workType,
    projectTypes: quote.projectTypes,
    quoteDate: quote.quoteDate,
    validUntil: quote.validUntil,
    taxPercent: quote.taxPercent,
    ...(typeof quote.designAvailable === 'boolean' ? { designAvailable: quote.designAvailable } : {}),
    notes: quote.notes,
    terms: quote.terms,
    status: quote.status === 'pending_approval' || quote.status === 'approved' || quote.status === 'sent' || quote.status === 'draft'
      ? quote.status
      : 'draft',
    lines: quote.lines.map((line) => {
      const marginMode =
        line.marginMode ??
        (line.kind === 'material' ? 'margin_percent' : 'sell')
      const sellTotal =
        line.sellTotalInput ??
        (marginMode === 'sell' ? line.unitSell * line.quantity : undefined)

      return {
        kind: line.kind,
        serviceId: line.serviceId,
        name: line.name,
        description: line.description,
        unit: line.unit,
        quantity: line.quantity,
        unitCost: line.unitCost,
        unitSell: line.unitSell,
        labourCost: line.labourCost,
        overheadPercent: line.overheadPercent,
        materials: line.materials.map((item) => ({
          materialId: item.materialId,
          materialName: item.materialName,
          qtyPerUnit: item.qtyPerUnit,
          materialUnit: item.materialUnit,
          wastagePercent: item.wastagePercent,
          rate: item.rate,
          rateSource: item.rateSource,
          vendorId: item.vendorId,
          vendorName: item.vendorName,
          rateUpdatedAt: item.rateUpdatedAt,
          ...(item.added ? { added: true } : {}),
        })),
        extras: line.extras.map((item) => ({
          label: item.label,
          amount: item.amount,
          source: item.source,
          vendorId: item.vendorId,
        })),
        discountType: line.discountType,
        discountValue: line.discountValue,
        marginMode,
        ...(marginMode === 'margin_percent'
          ? { marginPercent: line.marginPercentInput ?? line.marginPercent }
          : {}),
        ...(marginMode === 'sell' ? { sellTotal, unitSell: line.unitSell } : {}),
      }
    }),
  }
}
