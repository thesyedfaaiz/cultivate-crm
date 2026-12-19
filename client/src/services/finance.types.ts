import type { FinanceLedgerRow, FinanceSummary } from '../types/finance'
import type { Page, PageParams } from './pagination'

export interface FinanceListParams extends PageParams {
  from?: string
  to?: string
  locationId?: string
  clientId?: string
  projectId?: string
  kind?: string
  q?: string
}

export interface FinanceService {
  summary(params?: Omit<FinanceListParams, keyof PageParams>): Promise<FinanceSummary>
  ledger(params?: FinanceListParams): Promise<Page<FinanceLedgerRow>>
}