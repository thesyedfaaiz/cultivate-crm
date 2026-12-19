import { postFile } from '../lib/upload'
import type { DrawingDashboard, DrawingDetail, DrawingSummary, DrawingType } from '../types/drawing'
import type { Page, PageParams } from './pagination'
import { get, patch, post, query } from './http'

export interface DrawingListParams extends PageParams {
  projectId?: string
  contractId?: string
  type?: string
  status?: string
  q?: string
}

function encoded(value: string) {
  return encodeURIComponent(value)
}

export const drawingsApi = {
  list(params: DrawingListParams = {}) {
    return get<Page<DrawingSummary>>(`/drawings${query(params)}`)
  },
  get(drawingId: string) {
    return get<DrawingDetail>(`/drawings/${drawingId}`)
  },
  dashboard() {
    return get<DrawingDashboard>('/drawings/dashboard')
  },
  create(
    file: File,
    fields: {
      projectId?: string
      contractId?: string
      type: DrawingType
      name: string
      dueDate?: string
      note?: string
    },
  ) {
    return postFile<DrawingDetail>(`/drawings`, file, {
      ...(fields.projectId ? { 'x-project-id': encoded(fields.projectId) } : {}),
      ...(fields.contractId ? { 'x-contract-id': encoded(fields.contractId) } : {}),
      'x-drawing-type': encoded(fields.type),
      'x-drawing-name': encoded(fields.name),
      ...(fields.dueDate ? { 'x-due-date': encoded(fields.dueDate) } : {}),
      ...(fields.note ? { 'x-note': encoded(fields.note) } : {}),
    })
  },
  addVersion(drawingId: string, file: File, note: string) {
    return postFile<DrawingDetail>(`/drawings/${drawingId}/versions`, file, {
      'x-note': encoded(note),
    })
  },
  approve(drawingId: string) {
    return post<DrawingDetail>(`/drawings/${drawingId}/approve`)
  },
  requestRevision(drawingId: string, remark: string) {
    return post<DrawingDetail>(`/drawings/${drawingId}/revision`, { remark })
  },
  update(drawingId: string, patchBody: { name?: string; type?: DrawingType; dueDate?: string | null }) {
    return patch<DrawingDetail>(`/drawings/${drawingId}`, patchBody)
  },
  comment(drawingId: string, versionNumber: number, body: string) {
    return post<DrawingDetail>(`/drawings/${drawingId}/comments`, { versionNumber, body })
  },
}
