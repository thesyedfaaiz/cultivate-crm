import type { ClientRecord, ClientSummary } from '../types/client'
import type {
  ClientDocumentPayload,
  ClientDocumentRecord,
  DocumentListParams,
  DocumentUploadInput,
} from '../types/document'
import type { Page, PageParams } from './pagination'

export interface ClientListParams extends PageParams {
  q?: string
  type?: string
  status?: string
  locationId?: string
}

export type ClientPayload = Record<string, unknown>

export interface ClientsService {
  list(params?: ClientListParams): Promise<Page<ClientRecord>>
  summary(): Promise<ClientSummary>
  get(clientId: string): Promise<ClientRecord>
  create(payload: ClientPayload): Promise<ClientRecord>
  update(clientId: string, payload: ClientPayload): Promise<ClientRecord>
  listDocuments(clientId: string, params?: DocumentListParams): Promise<Page<ClientDocumentRecord>>
  createDocument(clientId: string, payload: ClientDocumentPayload): Promise<ClientDocumentRecord>
  updateDocument(
    clientId: string,
    documentId: string,
    payload: ClientDocumentPayload,
  ): Promise<ClientDocumentRecord>
  deleteDocument(clientId: string, documentId: string): Promise<void>
  uploadDocument(
    clientId: string,
    file: File,
    input: DocumentUploadInput,
  ): Promise<ClientDocumentRecord>
  replaceDocumentFile(
    clientId: string,
    documentId: string,
    file: File,
    input: DocumentUploadInput,
  ): Promise<ClientDocumentRecord>
}
