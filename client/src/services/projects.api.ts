import { postFile } from '../lib/upload'
import type { ProjectRecord } from '../types/project'
import type { Page } from './pagination'
import { del, get, patch, post, put, query } from './http'
import type {
  ProjectListParams,
  ProjectPayload,
  ProjectsService,
  StageCreatePayload,
  StagePatch,
  ReorderStagesPayload,
} from './projects.types'

export const projectsApi: ProjectsService = {
  list(params: ProjectListParams = {}) {
    return get<Page<ProjectRecord>>(`/projects${query(params)}`)
  },
  get(projectId: string) {
    return get<ProjectRecord>(`/projects/${projectId}`)
  },
  update(projectId: string, payload: ProjectPayload) {
    return patch<ProjectRecord>(`/projects/${projectId}`, payload)
  },
  addStage(projectId: string, serviceId: string, payload: StageCreatePayload) {
    return post<ProjectRecord>(`/projects/${projectId}/services/${serviceId}/stages`, payload)
  },
  updateStage(projectId: string, serviceId: string, stageId: string, stagePatch: StagePatch) {
    return patch<ProjectRecord>(`/projects/${projectId}/services/${serviceId}/stages/${stageId}`, stagePatch)
  },
  deleteStage(projectId: string, serviceId: string, stageId: string) {
    return del<ProjectRecord>(`/projects/${projectId}/services/${serviceId}/stages/${stageId}`)
  },
  reorderStages(projectId: string, serviceId: string, payload: ReorderStagesPayload) {
    return put<ProjectRecord>(
      `/projects/${projectId}/services/${serviceId}/stages/reorder`,
      payload,
    )
  },
  updateServiceActualCost(projectId: string, serviceId: string, actualCost: number) {
    return patch<ProjectRecord>(`/projects/${projectId}/services/${serviceId}/actual-cost`, {
      actualCost,
    })
  },
  addStagePhoto(projectId: string, serviceId: string, stageId: string, file: File) {
    return postFile<ProjectRecord>(
      `/projects/${projectId}/services/${serviceId}/stages/${stageId}/photos`,
      file,
    )
  },
  removeStagePhoto(projectId: string, serviceId: string, stageId: string, photoId: string) {
    return del<ProjectRecord>(
      `/projects/${projectId}/services/${serviceId}/stages/${stageId}/photos/${photoId}`,
    )
  },
  addPunchItem(
    projectId: string,
    payload: { description: string; assignedToUserId?: string },
  ) {
    return post<ProjectRecord>(`/projects/${projectId}/punch-list`, payload)
  },
  updatePunchItem(
    projectId: string,
    itemId: string,
    itemPatch: { status?: 'open' | 'done'; assignedToUserId?: string | null },
  ) {
    return patch<ProjectRecord>(`/projects/${projectId}/punch-list/${itemId}`, itemPatch)
  },
  close(projectId: string) {
    return post<ProjectRecord>(`/projects/${projectId}/close`)
  },
  createFromContract(payload: {
    contractId: string
    startDate?: string
    projectManagerUserId?: string
  }) {
    return post<{ _id: string }>('/projects/from-contract', payload)
  },
}
