/** Same list as the server. A payment stores the id. */
export const PAYMENT_METHODS = [
  { id: 'bank_transfer', label: 'Bank transfer' },
  { id: 'card', label: 'Card' },
  { id: 'check', label: 'Check' },
  { id: 'cash', label: 'Cash' },
] as const

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]['id']

const labels = new Map(PAYMENT_METHODS.map((method) => [method.id, method.label]))

export function paymentMethodLabel(id: string | undefined | null) {
  if (!id) return ''
  return labels.get(id as PaymentMethodId) ?? id
}

export type PartnerPaymentKind = 'subcontractor' | 'designer' | 'both'

export function partnerKindLabel(kind: string | undefined | null) {
  if (kind === 'designer') return 'Designer'
  if (kind === 'both') return 'Subcontractor & designer'
  if (kind === 'subcontractor') return 'Subcontractor'
  return ''
}
