import type { ClientRecord } from './client'

export type ContractStatus = 'draft' | 'signed' | 'active' | 'closed'
export type ChangeOrderStatus = 'pending' | 'approved' | 'rejected'

export interface ChangeOrderRecord {
  _id: string
  description: string
  value: number
  reason?: string
  status: ChangeOrderStatus
  approvedAt?: string
  approvalRequestId?: string
  createdAt?: string
}

export interface ContractRecord {
  _id: string
  contractNumber: string
  title: string
  status: ContractStatus
  originalValue: number
  currentValue: number
  startDate?: string
  endDate?: string
  signedAt?: string
  contractFileName?: string
  contractFileUrl?: string
  files?: Array<{ _id: string; fileId: string; name: string; createdAt?: string }>
  notes?: string
  changeOrders: ChangeOrderRecord[]
  clientId: ClientRecord | string
  locationId: { _id: string; name: string } | string
  quoteId:
    | {
        _id: string
        quoteNumber: string
        title: string
        grandTotal: number
        status: string
        workType?: string
        projectTypes?: string[]
      }
    | string
  createdAt?: string
  updatedAt?: string
}

export const CONTRACT_STATUS_OPTIONS: Array<{ value: ContractStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'signed', label: 'Signed' },
  { value: 'active', label: 'Active' },
  { value: 'closed', label: 'Completed' },
]

export function money(value: number, currency = 'USD') {
  const amount = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)
}

export function contractClientName(contract: ContractRecord) {
  if (typeof contract.clientId === 'string') return '—'
  return contract.clientId?.name ?? '—'
}

export function contractQuoteLabel(contract: ContractRecord) {
  if (typeof contract.quoteId === 'string') return '—'
  return contract.quoteId?.quoteNumber ?? '—'
}
