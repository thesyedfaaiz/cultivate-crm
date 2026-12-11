export interface VendorPaymentRecord {
  _id: string
  vendorId: string
  vendorName: string
  locationId: string
  locationName: string
  amount: number
  paidAt: string
  method?: string
  description: string
  billNumber?: string
  note?: string
  createdAt?: string
  recordedByName?: string | null
}

export interface VendorPaymentSummary {
  paid: number
}

export interface VendorPaymentPayload {
  locationId: string
  amount: number
  paidAt: string
  method: string
  description: string
  billNumber?: string
  note?: string
}
