export type FinanceLedgerKind = 'client_in' | 'partner_out' | 'vendor_out'

export interface FinanceLedgerRow {
  _id: string
  source: 'payment' | 'vendor'
  kind: FinanceLedgerKind
  flow: 'in' | 'out'
  amount: number
  paidAt: string
  method?: string
  locationId: string
  locationName?: string
  counterpartyLabel: string
  detail?: string
  clientId?: string
  contractId?: string
  projectId?: string
  partnerId?: string
  vendorId?: string
  projectLabel?: string
  recordedByName?: string | null
}

export interface FinanceCashSummary {
  cashIn: number
  cashOutPartner: number
  cashOutVendor: number
  cashOut: number
  netCash: number
  movementCount: number
}

export interface FinanceSummary {
  period: { from?: string; to?: string }
  cash: FinanceCashSummary
}

export function financeKindLabel(kind: FinanceLedgerKind) {
  switch (kind) {
    case 'client_in':
      return 'Client receipt'
    case 'partner_out':
      return 'Partner payout'
    case 'vendor_out':
      return 'Vendor payment'
    default:
      return kind
  }
}

export function financeFlowLabel(flow: 'in' | 'out') {
  return flow === 'in' ? 'Cash in' : 'Cash out'
}