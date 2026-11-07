import type { ClientRecord } from './client'

export type ProjectType =
  | 'landscape'
  | 'construction'
  | 'inspection'
  | 'maintenance'
  | 'other'

export type ProjectStatus = 'active' | 'on_hold' | 'done'
export type StageStatus = 'not_started' | 'in_progress' | 'done'
export type PunchStatus = 'open' | 'done'

export interface ProjectUserRef {
  _id: string
  firstName?: string
  lastName?: string
  email?: string
}

export interface ProjectStage {
  _id: string
  name: string
  status: StageStatus
  progressPercent: number
  dueDate?: string
  assignedUserIds?: string[]
  notes?: string
  sortOrder: number
  completedAt?: string
}

export interface PunchItem {
  _id: string
  description: string
  status: PunchStatus
  assignedToUserId?: string | ProjectUserRef
  createdByUserId?: string
  closedByUserId?: string
  closedAt?: string
  createdAt?: string
}

export interface RecurringBilling {
  enabled: boolean
  startDate?: string
  months?: number
  amount?: number
  scope?: string
}

export interface ProjectRecord {
  _id: string
  projectNumber: string
  title: string
  projectType: ProjectType
  status: ProjectStatus
  budget: number
  startDate?: string
  targetCompletionDate?: string
  completedAt?: string
  notes?: string
  recurringBilling?: RecurringBilling
  stages: ProjectStage[]
  punchList: PunchItem[]
  siteSupervisorUserId?: ProjectUserRef | string | null
  projectManagerUserId?: ProjectUserRef | string | null
  fieldStaffUserIds?: string[]
  clientId: ClientRecord | string
  locationId: { _id: string; name: string; code?: string } | string
  contractId:
    | {
        _id: string
        contractNumber: string
        title: string
        status: string
        currentValue: number
      }
    | string
  quoteId:
    | {
        _id: string
        quoteNumber: string
        title: string
        totalCost: number
        grandTotal: number
        status: string
        projectType?: string
      }
    | string
  createdAt?: string
  updatedAt?: string
}

export const PROJECT_TYPE_OPTIONS: Array<{ value: ProjectType; label: string }> = [
  { value: 'landscape', label: 'Landscape' },
  { value: 'construction', label: 'Construction' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'other', label: 'Other' },
]

export const PROJECT_STATUS_OPTIONS: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'done', label: 'Done' },
]

export const STAGE_STATUS_OPTIONS: Array<{ value: StageStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

export function money(value: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value || 0)
}

export function projectClientName(project: ProjectRecord) {
  if (typeof project.clientId === 'string') return '—'
  return project.clientId?.name ?? '—'
}

export function projectContractLabel(project: ProjectRecord) {
  if (typeof project.contractId === 'string') return '—'
  return project.contractId?.contractNumber ?? '—'
}

export function projectUserName(user?: ProjectUserRef | string | null) {
  if (!user || typeof user === 'string') return '—'
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
  return name || user.email || '—'
}

export function stageProgress(project: ProjectRecord) {
  if (!project.stages?.length) return 0
  const total = project.stages.reduce((sum, stage) => sum + (stage.progressPercent || 0), 0)
  return Math.round(total / project.stages.length)
}

export function openPunchCount(project: ProjectRecord) {
  return (project.punchList ?? []).filter((item) => item.status !== 'done').length
}
