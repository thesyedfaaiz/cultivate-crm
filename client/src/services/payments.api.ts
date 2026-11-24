import type { PaymentRecord } from '../types/payment'
import { del, get, post, query } from './http'
import type { PaymentListParams, PaymentPage, PaymentsService } from './payments.types'
import type { PaymentPayload } from '../types/payment'

export const paymentsApi: PaymentsService = {
  list(params: PaymentListParams) {
    return get<PaymentPage>(`/payments${query(params)}`)
  },
  record(payload: PaymentPayload) {
    return post<PaymentRecord>('/payments', payload)
  },
  async void(paymentId: string) {
    await del<unknown>(`/payments/${paymentId}`)
  },
}
