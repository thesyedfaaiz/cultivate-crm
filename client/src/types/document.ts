export type DocumentCategory = 'general' | 'contract' | 'design'

export const DOCUMENT_CATEGORY_OPTIONS: Array<{ value: DocumentCategory; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'contract', label: 'Contract' },
  { value: 'design', label: 'Design' },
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

export function formatDocumentDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export interface DocumentUploadInput {
  name: string
  note?: string
  category?: DocumentCategory
  projectId?: string
  contractId?: string
}
