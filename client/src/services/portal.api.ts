import { api } from '../lib/api'
import type { PortalContract, PortalDocumentPage, PortalHome, PortalPayments, PortalProject, PortalProjectDetail, PortalTimelineService } from '../types/portal'

async function get<T>(path: string, params?: Record<string, string | number>) {
  const { data } = await api.get<{ data: T }>(`/portal${path}`, { params })
  return data.data
}

export const portalApi = {
  home: () => get<PortalHome>('/home'),
  projects: () => get<PortalProject[]>('/projects'),
  project: (id: string) => get<PortalProjectDetail>(`/projects/${id}`),
  timeline: (id: string) => get<PortalTimelineService[]>(`/projects/${id}/timeline`),
  contract: (id: string) => get<PortalContract>(`/contracts/${id}`),
  documents: (page: number, projectId?: string) => get<PortalDocumentPage>('/documents', { page, ...(projectId ? { projectId } : {}) }),
  payments: () => get<PortalPayments>('/payments/summary'),
}
