import type { QuotePreview, QuoteRecord, QuoteSettings } from '../types/quote'
import type { Page, PageParams } from './pagination'

export interface QuoteListParams extends PageParams {
  clientId?: string
  status?: string
  unassigned?: boolean
}

export interface QuoteDecision {
  decision: 'approved' | 'rejected'
  decisionNote?: string
}

export type QuotePayload = Record<string, unknown>

export interface SuggestQuoteServicesPayload {
  scope: string
  workType: string
  projectTypes?: string[]
  excludeServiceIds?: string[]
}

export interface SuggestedQuoteService {
  serviceId: string
  name: string
  unit: string
  pricingMode: 'simple' | 'material'
  quantity: number | null
}

export interface SuggestQuoteServicesResult {
  services: SuggestedQuoteService[]
  unmatched: string[]
}

export interface QuoteSendResult {
  quote: QuoteRecord
  email: {
    to: string
    delivery: 'smtp' | 'console'
  }
}

export interface QuotesService {
  list(params?: QuoteListParams): Promise<Page<QuoteRecord>>
  get(quoteId: string): Promise<QuoteRecord>
  getSettings(): Promise<QuoteSettings>
  preview(payload: QuotePayload): Promise<QuotePreview>
  suggestScopeServices(payload: SuggestQuoteServicesPayload): Promise<SuggestQuoteServicesResult>
  create(payload: QuotePayload): Promise<QuoteRecord>
  update(quoteId: string, payload: QuotePayload): Promise<QuoteRecord>
  decide(quoteId: string, payload: QuoteDecision): Promise<QuoteRecord>
  send(quoteId: string): Promise<QuoteSendResult>
  delete(quoteId: string): Promise<{ id: string; deleted: boolean }>
  downloadPdf(quoteId: string): Promise<Blob>
}
