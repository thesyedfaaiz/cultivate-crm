import { api } from '../lib/api'
import type { QuotePreview, QuoteRecord, QuoteSettings } from '../types/quote'
import type { Page } from './pagination'
import { del, get, patch, post, query } from './http'
import type {
  QuoteDecision,
  QuoteListParams,
  QuotePayload,
  QuoteSendResult,
  QuotesService,
  SuggestQuoteServicesPayload,
  SuggestQuoteServicesResult,
} from './quotes.types'

export const quotesApi: QuotesService = {
  list(params: QuoteListParams = {}) {
    return get<Page<QuoteRecord>>(`/quotes${query(params)}`)
  },
  get(quoteId: string) {
    return get<QuoteRecord>(`/quotes/${quoteId}`)
  },
  getSettings() {
    return get<QuoteSettings>('/quotes/settings')
  },
  preview(payload: QuotePayload) {
    return post<QuotePreview>('/quotes/preview', payload)
  },
  suggestScopeServices(payload: SuggestQuoteServicesPayload) {
    return post<SuggestQuoteServicesResult>('/quotes/scope-services', payload)
  },
  create(payload: QuotePayload) {
    return post<QuoteRecord>('/quotes', payload)
  },
  update(quoteId: string, payload: QuotePayload) {
    return patch<QuoteRecord>(`/quotes/${quoteId}`, payload)
  },
  decide(quoteId: string, payload: QuoteDecision) {
    return post<QuoteRecord>(`/quotes/${quoteId}/decide`, payload)
  },
  send(quoteId: string) {
    return post<QuoteSendResult>(`/quotes/${quoteId}/send`)
  },
  delete(quoteId: string) {
    return del<{ id: string; deleted: boolean }>(`/quotes/${quoteId}`)
  },
  async downloadPdf(quoteId: string) {
    const response = await api.get<Blob>(`/quotes/${quoteId}/pdf`, { responseType: 'blob' })
    return new Blob([response.data], { type: 'application/pdf' })
  },
}
