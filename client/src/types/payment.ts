export interface PaymentContractRef {
  _id: string
  contractNumber?: string
  title?: string
  status?: string
  currentValue?: number
}

export interface PaymentRecord {
  _id: string
  amount: number
  paidAt: string
  note?: string
  createdAt?: string
  contractId: PaymentContractRef | string
  recordedByName?: string | null
}

export interface PaymentContractBalance {
  _id: string
  contractNumber: string
  title: string
  status: string
  currentValue: number
  received: number
  balance: number
}

export interface PaymentSummary {
  received: number
  outstanding: number
  contracts: PaymentContractBalance[]
}

export interface PaymentPayload {
  clientId: string
  contractId: string
  amount: number
  paidAt: string
  note?: string
}
