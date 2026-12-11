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
  /** Missing on rows recorded before methods existed. Those display as an em dash. */
  direction?: 'client' | 'partner'
  method?: string
  partnerId?: string
  partnerName?: string
  partnerType?: 'subcontractor' | 'designer' | 'both'
  trade?: string
}

export interface PaymentPartnerBalance {
  partnerId: string
  name: string
  type: 'subcontractor' | 'designer' | 'both'
  trade: string
  owed: number
  paid: number
  balance: number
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
  /** Present on project-scoped lists. Owed is $0 until a quote line has a partner. */
  partners?: {
    owed: number
    paid: number
    balance: number
    people: PaymentPartnerBalance[]
  }
}

export interface PaymentPayload {
  clientId?: string
  contractId?: string
  projectId?: string
  direction?: 'client' | 'partner'
  amount: number
  paidAt: string
  method: string
  note?: string
  partnerId?: string
  trade?: string
}
