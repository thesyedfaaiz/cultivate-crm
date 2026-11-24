import { postFile } from '../lib/upload'
import type { ClientRecord, ClientSummary } from '../types/client'
import type {
  ClientDocumentPayload,
  ClientDocumentRecord,
  DocumentListParams,
  DocumentUploadInput,
} from '../types/document'
import type { Page } from './pagination'
import { del, get, patch, post, query } from './http'
import type { ClientListParams, ClientPayload, ClientsService } from './clients.types'

export const clientsApi: ClientsService = {
  list(params: ClientListParams = {}) {
    return get<Page<ClientRecord>>(`/clients${query(params)}`)
  },
  summary() {
    return get<ClientSummary>('/clients/summary')
  },
  get(clientId: string) {
    return get<ClientRecord>(`/clients/${clientId}`)
  },
  create(payload: ClientPayload) {
    return post<ClientRecord>('/clients', payload)
  },
  update(clientId: string, payload: ClientPayload) {
    return patch<ClientRecord>(`/clients/${clientId}`, payload)
  },
  listDocuments(clientId: string, params: DocumentListParams = {}) {
    return get<Page<ClientDocumentRecord>>(`/clients/${clientId}/documents${query(params)}`)
  },
  createDocument(clientId: string, payload: ClientDocumentPayload) {
    return post<ClientDocumentRecord>(`/clients/${clientId}/documents`, payload)
  },
  updateDocument(clientId: string, documentId: string, payload: ClientDocumentPayload) {
    return patch<ClientDocumentRecord>(`/clients/${clientId}/documents/${documentId}`, payload)
  },
  async deleteDocument(clientId: string, documentId: string) {
    await del<unknown>(`/clients/${clientId}/documents/${documentId}`)
  },
  uploadDocument(clientId: string, file: File, input: DocumentUploadInput) {
    return postFile<ClientDocumentRecord>(`/clients/${clientId}/documents/upload`, file, documentFileHeaders(input))
  },
  replaceDocumentFile(clientId: string, documentId: string, file: File, input: DocumentUploadInput) {
    return postFile<ClientDocumentRecord>(
      `/clients/${clientId}/documents/${documentId}/file`,
      file,
      documentFileHeaders(input, true),
    )
  },
}

function documentFileHeaders(input: DocumentUploadInput, includeEmptyNote = false) {
  return {
    ...(input.name ? { 'x-document-name': encodeURIComponent(input.name) } : {}),
    ...(input.note || includeEmptyNote ? { 'x-document-note': encodeURIComponent(input.note ?? '') } : {}),
    ...(input.category ? { 'x-document-category': encodeURIComponent(input.category) } : {}),
    ...(input.contractId ? { 'x-document-contract-id': encodeURIComponent(input.contractId) } : {}),
    ...(input.projectId ? { 'x-document-project-id': encodeURIComponent(input.projectId) } : {}),
  }
}
