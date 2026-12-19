import type { FinanceLedgerKind } from '../types/finance'

export type FinanceFlowFilter = 'all' | 'in' | 'out'
export type FinanceSourceFilter = 'all' | FinanceLedgerKind

/** Maps UI direction + source to the single `kind` query param the API already supports. */
export function financeKindApiParam(
  flow: FinanceFlowFilter,
  source: FinanceSourceFilter,
): string | undefined {
  if (flow === 'all' && source === 'all') return undefined
  if (flow === 'in' && source === 'all') return 'in'
  if (flow === 'out' && source === 'all') return 'out'
  if (flow === 'all' && source !== 'all') return source
  if (flow === 'in' && source === 'client_in') return 'client_in'
  if (flow === 'out' && source === 'partner_out') return 'partner_out'
  if (flow === 'out' && source === 'vendor_out') return 'vendor_out'
  if (flow === 'in') return 'in'
  if (flow === 'out') return 'out'
  return undefined
}

export function financeSourceDisabled(
  source: FinanceSourceFilter,
  flow: FinanceFlowFilter,
): boolean {
  if (source === 'all') return false
  if (flow === 'in') return source !== 'client_in'
  if (flow === 'out') return source === 'client_in'
  return false
}

/** When direction changes, clear incompatible source selections. */
export function financeSourceAfterFlowChange(
  flow: FinanceFlowFilter,
  source: FinanceSourceFilter,
): FinanceSourceFilter {
  if (source === 'all') return source
  if (financeSourceDisabled(source, flow)) return 'all'
  return source
}