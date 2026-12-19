import { formatDate } from '../lib/formatDate'

export type DocumentCategory = 'general' | 'contract' | 'design'

export const DOCUMENT_CATEGORY_OPTIONS: Array<{ value: DocumentCategory; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'contract', label: 'Contract' },
  { value: 'design', label: 'Design' },
]

/** Segments users can pick in Documents. Contract files come from the contract form only. */
export const DOCUMENT_SEGMENT_CHOICES: Array<{ value: Exclude<DocumentCategory, 'contract' | 'design'>; label: string }> = [
  { value: 'general', label: 'General' },
]

export interface ClientDocumentRecord {
  _id: string
  name: string
  url?: string
  fileId?: string
  note?: string
  category?: DocumentCategory
  projectId?: string
  contractId?: string
  createdAt?: string
  updatedAt?: string
}

export interface ClientDocumentPayload {
  name: string
  url?: string
  note?: string
  category?: DocumentCategory
  projectId?: string
  contractId?: string
}

export interface DocumentListParams {
  page?: number
  pageSize?: number
  projectId?: string
  contractId?: string
  category?: DocumentCategory
  unassigned?: boolean
}

/** @deprecated Prefer formatDate from lib/formatDate */
export function formatDocumentDate(value?: string) {
  return formatDate(value)
}

export interface DocumentUploadInput {
  name: string
  note?: string
  category?: DocumentCategory
  projectId?: string
  contractId?: string
}
