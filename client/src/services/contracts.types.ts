import type { ContractRecord } from '../types/contract'
import type { Page, PageParams } from './pagination'

export interface ContractListParams extends PageParams {
  clientId?: string
  quoteId?: string
}

export type ContractPayload = Record<string, unknown>

export interface ChangeOrderPayload {
  description: string
  value: number
  reason?: string
}

export interface ContractsService {
  list(params?: ContractListParams): Promise<Page<ContractRecord>>
  get(contractId: string): Promise<ContractRecord>
  update(contractId: string, payload: ContractPayload): Promise<ContractRecord>
  addChangeOrder(contractId: string, payload: ChangeOrderPayload): Promise<ContractRecord>
  createFromQuote(payload: {
    quoteId: string
    title: string
    status: 'draft'
  }): Promise<{ _id: string }>
  addFile(contractId: string, file: File): Promise<ContractRecord>
  removeFile(contractId: string, fileId: string): Promise<ContractRecord>
}
