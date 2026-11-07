import type { ClientRecord } from './client'

export type QuoteStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'expired'

export type QuoteProjectType =
  | 'landscape'
  | 'hardscape'
  | 'construction'
  | 'inspection'
  | 'maintenance'
  | 'other'

export type QuoteLineKind = 'simple' | 'material' | 'stage' | 'custom'

export interface QuoteLineMaterial {
  materialName: string
  qtyPerUnit: number
  materialUnit?: string
  wastagePercent?: number
  materialQty?: number
  rate: number
  cost?: number
  vendorName?: string
}

export interface QuoteLineExtra {
  label: string
  amount: number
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
  marginPercent: number
  lowMargin: boolean
  clientLabel?: string
  clientScope?: string
  // builder-only fields
  marginMode?: 'margin_percent' | 'margin_amount' | 'sell'
  marginPercentInput?: number
  sellTotalInput?: number
}

export interface QuoteRecord {
  _id: string
  quoteNumber: string
  title: string
  projectType: QuoteProjectType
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
  notes?: string
  terms?: string
  createdAt?: string
  updatedAt?: string
}

export interface QuoteSettings {
  taxPercent: number
  overheadPercent: number
  minMarginPercent: number
  quoteValidityDays: number
  defaultPaymentTerms: string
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

export const PROJECT_TYPE_OPTIONS: Array<{ value: QuoteProjectType; label: string }> = [
  { value: 'landscape', label: 'Landscape' },
  { value: 'hardscape', label: 'Hardscape' },
  { value: 'construction', label: 'Construction' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'other', label: 'Other' },
]

export function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0)
}

export function emptyQuoteLine(kind: QuoteLineKind = 'simple'): QuoteLine {
  const usesExplicitSell = kind === 'simple' || kind === 'stage' || kind === 'custom'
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
  projectType: QuoteProjectType
  quoteDate?: string
  validUntil?: string
  taxPercent: number
  notes?: string
  terms?: string
  status?: QuoteStatus
  lines: QuoteLine[]
}) {
  return {
    clientId: quote.clientId,
    locationId: quote.locationId,
    title: quote.title,
    projectType: quote.projectType,
    quoteDate: quote.quoteDate,
    validUntil: quote.validUntil,
    taxPercent: quote.taxPercent,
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
          materialName: item.materialName,
          qtyPerUnit: item.qtyPerUnit,
          materialUnit: item.materialUnit,
          wastagePercent: item.wastagePercent,
          rate: item.rate,
          vendorName: item.vendorName,
        })),
        extras: line.extras,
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
