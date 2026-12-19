import type { FinanceLedgerRow, FinanceSummary } from '../types/finance'
import { get, query } from './http'
import type { Page } from './pagination'
import type { FinanceListParams, FinanceService } from './finance.types'

export const financeApi: FinanceService = {
  summary(params = {}) {
    const { page: _p, pageSize: _s, ...rest } = params
    return get<FinanceSummary>(`/payments/finance/summary${query(rest)}`)
  },
  ledger(params = {}) {
    return get<Page<FinanceLedgerRow>>(`/payments/finance/ledger${query(params)}`)
  },
}