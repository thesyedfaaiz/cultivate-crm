import type { ProjectRecord, StageStatus } from '../types/project'
import type { Page, PageParams } from './pagination'

export interface ProjectListParams extends PageParams {
  clientId?: string
  contractId?: string
  workType?: string
}

export type ProjectPayload = Record<string, unknown>

export type StagePatch = Partial<{
  status: StageStatus
  dueDate: string | null
  notes: string
  assignedUserIds: string[]
}>

export interface ProjectsService {
  list(params?: ProjectListParams): Promise<Page<ProjectRecord>>
  get(projectId: string): Promise<ProjectRecord>
  update(projectId: string, payload: ProjectPayload): Promise<ProjectRecord>
  updateStage(projectId: string, serviceId: string, stageId: string, patch: StagePatch): Promise<ProjectRecord>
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
  createFromContract(payload: { contractId: string; startDate?: string }): Promise<{ _id: string }>
}
