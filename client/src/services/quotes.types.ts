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
  create(payload: QuotePayload): Promise<QuoteRecord>
  update(quoteId: string, payload: QuotePayload): Promise<QuoteRecord>
  decide(quoteId: string, payload: QuoteDecision): Promise<QuoteRecord>
  send(quoteId: string): Promise<QuoteSendResult>
  downloadPdf(quoteId: string): Promise<Blob>
}
