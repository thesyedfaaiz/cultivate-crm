import type { ProjectRecord, StageStatus } from '../types/project'
import type { Page, PageParams } from './pagination'

export interface ProjectListParams extends PageParams {
  clientId?: string
  contractId?: string
  workType?: string
  locationId?: string
}

export type ProjectPayload = Record<string, unknown>

export type StagePatch = Partial<{
  name: string
  weight: number
  status: StageStatus
  dueDate: string | null
  notes: string
  assignedUserIds: string[]
  notifyMediaFileIds: string[]
  afterStageId: 'start' | 'end' | string
}>

export type ReorderStagesPayload = {
  stageIds: string[]
}

export type StageCreatePayload = {
  name: string
  weight?: number
  status?: StageStatus
  dueDate?: string | null
  notes?: string
  assignedUserIds?: string[]
  /** Omit = end of list. `start` = first; otherwise insert after this stage id. */
  afterStageId?: 'start' | string
}

export interface ProjectsService {
  list(params?: ProjectListParams): Promise<Page<ProjectRecord>>
  get(projectId: string): Promise<ProjectRecord>
  update(projectId: string, payload: ProjectPayload): Promise<ProjectRecord>
  addStage(projectId: string, serviceId: string, payload: StageCreatePayload): Promise<ProjectRecord>
  updateStage(projectId: string, serviceId: string, stageId: string, patch: StagePatch): Promise<ProjectRecord>
  deleteStage(projectId: string, serviceId: string, stageId: string): Promise<ProjectRecord>
  reorderStages(
    projectId: string,
    serviceId: string,
    payload: ReorderStagesPayload,
  ): Promise<ProjectRecord>
  updateServiceActualCost(projectId: string, serviceId: string, actualCost: number): Promise<ProjectRecord>
  addStagePhoto(projectId: string, serviceId: string, stageId: string, file: File): Promise<ProjectRecord>
  removeStagePhoto(projectId: string, serviceId: string, stageId: string, photoId: string): Promise<ProjectRecord>
  addPunchItem(
    projectId: string,
    payload: { description: string; assignedToUserId?: string },
  ): Promise<ProjectRecord>
  updatePunchItem(
    projectId: string,
    itemId: string,
    patch: { status?: 'open' | 'done'; assignedToUserId?: string | null },
  ): Promise<ProjectRecord>
  close(projectId: string): Promise<ProjectRecord>
  createFromContract(payload: {
    contractId: string
    startDate?: string
    projectManagerUserId?: string
  }): Promise<{ _id: string }>
}
