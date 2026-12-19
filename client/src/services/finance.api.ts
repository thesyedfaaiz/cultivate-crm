import type { FinanceLedgerRow, FinanceSummary } from '../types/finance'
import { get, query } from './http'
import type { Page } from './pagination'
import type { FinanceService } from './finance.types'

export const financeApi: FinanceService = {
  summary(params = {}) {
    return get<FinanceSummary>(`/payments/finance/summary${query(params)}`)
  },
  ledger(params = {}) {
    return get<Page<FinanceLedgerRow>>(`/payments/finance/ledger${query(params)}`)
  },
}