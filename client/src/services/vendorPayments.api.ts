import type { VendorPaymentPayload, VendorPaymentRecord } from '../types/vendorPayment'
import { del, get, post, query } from './http'
import type { VendorPaymentListParams, VendorPaymentPage, VendorPaymentsService } from './vendorPayments.types'

export const vendorPaymentsApi: VendorPaymentsService = {
  list(vendorId: string, params: VendorPaymentListParams) {
    return get<VendorPaymentPage>(`/payments/vendors/${vendorId}${query(params)}`)
  },
  record(vendorId: string, payload: VendorPaymentPayload) {
    return post<VendorPaymentRecord>(`/payments/vendors/${vendorId}`, payload)
  },
  async void(vendorId: string, paymentId: string) {
    await del<unknown>(`/payments/vendors/${vendorId}/${paymentId}`)
  },
}
