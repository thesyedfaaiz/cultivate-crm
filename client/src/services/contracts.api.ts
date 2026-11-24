import { postFile } from '../lib/upload'
import type { ContractRecord } from '../types/contract'
import type { Page } from './pagination'
import { del, get, patch, post, query } from './http'
import type {
  ChangeOrderPayload,
  ContractListParams,
  ContractPayload,
  ContractsService,
} from './contracts.types'

export const contractsApi: ContractsService = {
  list(params: ContractListParams = {}) {
    return get<Page<ContractRecord>>(`/contracts${query(params)}`)
  },
  get(contractId: string) {
    return get<ContractRecord>(`/contracts/${contractId}`)
  },
  update(contractId: string, payload: ContractPayload) {
    return patch<ContractRecord>(`/contracts/${contractId}`, payload)
  },
  addChangeOrder(contractId: string, payload: ChangeOrderPayload) {
    return post<ContractRecord>(`/contracts/${contractId}/change-orders`, payload)
  },
  createFromQuote(payload) {
    return post<{ _id: string }>('/contracts/from-quote', payload)
  },
  addFile(contractId: string, file: File) {
    return postFile<ContractRecord>(`/contracts/${contractId}/files`, file)
  },
  removeFile(contractId: string, fileId: string) {
    return del<ContractRecord>(`/contracts/${contractId}/files/${fileId}`)
  },
}
