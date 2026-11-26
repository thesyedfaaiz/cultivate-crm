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

/** Client/project payment hub card — contract money with optional linked project. */
export interface PaymentProjectCard {
  projectId: string | null
  projectNumber?: string
  projectTitle?: string
  projectStatus?: string
  contractId: string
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
  projects?: PaymentProjectCard[]
  /** Present on project-scoped lists. */
  contract?: PaymentContractBalance
}

export interface PaymentPayload {
  clientId?: string
  contractId?: string
  projectId?: string
  amount: number
  paidAt: string
  note?: string
}
