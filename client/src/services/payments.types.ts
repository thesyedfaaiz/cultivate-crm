import type { PaymentPayload, PaymentRecord, PaymentSummary } from '../types/payment'
import type { Page, PageParams } from './pagination'

export interface PaymentListParams extends PageParams {
  clientId?: string
  projectId?: string
  direction?: 'client' | 'partner'
  method?: string
  partnerType?: string
  trade?: string
  q?: string
}

export interface PaymentPage extends Page<PaymentRecord> {
  summary: PaymentSummary
}

export interface PaymentsService {
  list(params: PaymentListParams): Promise<PaymentPage>
  record(payload: PaymentPayload): Promise<PaymentRecord>
  void(paymentId: string): Promise<void>
}
