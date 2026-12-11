import type { VendorPaymentPayload, VendorPaymentRecord, VendorPaymentSummary } from '../types/vendorPayment'
import type { Page, PageParams } from './pagination'

export interface VendorPaymentListParams extends PageParams {
  method?: string
  locationId?: string
  q?: string
}

export interface VendorPaymentPage extends Page<VendorPaymentRecord> {
  summary: VendorPaymentSummary
}

export interface VendorPaymentsService {
  list(vendorId: string, params: VendorPaymentListParams): Promise<VendorPaymentPage>
  record(vendorId: string, payload: VendorPaymentPayload): Promise<VendorPaymentRecord>
  void(vendorId: string, paymentId: string): Promise<void>
}
