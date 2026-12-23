import type { ClientRecord } from './client'
import { progressFromServices } from '../lib/serviceProgress'
import type { ProjectSubtypeId, WorkTypeId } from '../lib/workCatalog'

export type ProjectStatus = 'active' | 'on_hold' | 'done'
export type StageStatus = 'not_started' | 'in_progress' | 'review' | 'done'
export type PunchStatus = 'open' | 'done'
export type ScheduleStatus = 'on_track' | 'at_risk' | 'delayed'

export interface ProjectUserRef {
  _id: string
  firstName?: string
  lastName?: string
  email?: string
}

export interface StagePhoto {
  _id: string
  fileId: string
  name: string
}

export interface ProjectServiceStage {
  _id: string
  name: string
  /** Share of this service. The stages of one service add up to 100. */
  weight: number
  status: StageStatus
  dueDate?: string
  /** Baseline due date; auto-shift only moves `dueDate`. */
  plannedDueDate?: string
  assignedUserIds?: Array<string | ProjectUserRef>
  notes?: string
  photos?: StagePhoto[]
  sortOrder: number
  completedAt?: string
}

export interface ProjectServiceItem {
  _id: string
  serviceId?: string
  name: string
  /** Expected cost from the quote line. Fixed for the life of the project. */
  cost: number
  /** Partner chosen on the quote line for this service. */
  partnerId?: string
  partnerName?: string
  /** Actual cost incurred. Set when every stage on this service is done. */
  actualCost?: number | null
  actualCostRecordedAt?: string
  actualCostRecordedByUserId?: string | ProjectUserRef
  progressPercent: number
  sortOrder: number
  stages: ProjectServiceStage[]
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

export interface ProjectWarranty {
  startDate?: string
  endDate?: string
  terms?: string
}

export interface ProjectJournalNote {
  _id?: string
  body: string
  noteDate: string
  sortOrder?: number
}

export interface ProjectRecord {
  _id: string
  projectNumber: string
  title: string
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
  status: ProjectStatus
  budget: number
  startDate?: string
  targetCompletionDate?: string
  plannedTargetCompletionDate?: string
  scheduleStatus?: ScheduleStatus
  scheduleSlipDays?: number
  completedAt?: string
  /** @deprecated Use journalNotes. */
  notes?: string
  journalNotes?: ProjectJournalNote[]
  recurringBilling?: RecurringBilling
  warranty?: ProjectWarranty
  /** Derived from service progress. Stored so lists and the project agree. */
  progressPercent: number
  services: ProjectServiceItem[]
  punchList: PunchItem[]
  projectManagerUserId?: ProjectUserRef | string | null
  fieldStaffUserIds?: string[]
  designerUserIds?: Array<string | ProjectUserRef>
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
        /** Sell price before discount and tax. */
        subtotal?: number
        totalDiscount?: number
        totalCost: number
        /** Sell after discount, minus cost. Tax is not included. */
        totalMargin?: number
        grandTotal: number
        status: string
        workType?: string
        projectTypes?: string[]
      }
    | string
  createdAt?: string
  updatedAt?: string
}

export const PROJECT_STATUS_OPTIONS: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'done', label: 'Done' },
]

export const STAGE_STATUS_OPTIONS: Array<{ value: StageStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'review', label: 'Review' },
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

export function userIdOf(user?: ProjectUserRef | string | null) {
  if (!user) return ''
  return typeof user === 'string' ? user : user._id
}

export function peopleLabel(users?: Array<ProjectUserRef | string | null | undefined>) {
  const names = (users ?? []).map((user) => projectUserName(user)).filter((name) => name !== '—')
  return names.length ? names.join(', ') : '—'
}

function todayKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Due date is before today and the stage is still open. Today itself is on time. */
export function isStageLate(stage: Pick<ProjectServiceStage, 'status' | 'dueDate'>) {
  if (stage.status === 'done' || !stage.dueDate) return false
  return stage.dueDate.slice(0, 10) < todayKey()
}

/** Open stage whose planned baseline is still behind today (schedule has slipped). */
export function isStageScheduleDelayed(
  stage: Pick<ProjectServiceStage, 'status' | 'dueDate' | 'plannedDueDate'>,
) {
  if (stage.status === 'done') return false
  const planned = (stage.plannedDueDate ?? stage.dueDate)?.slice(0, 10)
  if (!planned) return false
  return planned < todayKey()
}

export function scheduleStatusLabel(status?: ScheduleStatus) {
  switch (status) {
    case 'delayed':
      return 'Delayed'
    case 'at_risk':
      return 'At risk'
    case 'on_track':
    default:
      return 'On track'
  }
}

export function projectProgress(project: Pick<ProjectRecord, 'services'>) {
  return progressFromServices(project.services ?? [])
}

export function serviceStatus(service: Pick<ProjectServiceItem, 'stages' | 'progressPercent'>): StageStatus {
  const stages = service.stages ?? []
  if (stages.length > 0 && stages.every((stage) => stage.status === 'done')) return 'done'
  if (
    service.progressPercent > 0 ||
    stages.some((stage) => stage.status === 'in_progress' || stage.status === 'review' || stage.status === 'done')
  ) {
    return 'in_progress'
  }
  return 'not_started'
}

/** Every stage on the service is done — ready for actual cost. */
export function serviceIsComplete(service: Pick<ProjectServiceItem, 'stages'>) {
  const stages = service.stages ?? []
  return stages.length > 0 && stages.every((stage) => stage.status === 'done')
}

export function serviceHasActualCost(service: Pick<ProjectServiceItem, 'actualCost'>) {
  return service.actualCost !== undefined && service.actualCost !== null
}

export function projectCostSummary(project: Pick<ProjectRecord, 'services' | 'budget'>) {
  const services = project.services ?? []
  const expected = services.reduce((sum, service) => sum + Math.max(0, service.cost || 0), 0) || project.budget || 0
  const withActual = services.filter((service) => serviceHasActualCost(service))
  const actual = withActual.reduce((sum, service) => sum + Math.max(0, Number(service.actualCost) || 0), 0)
  const expectedRecorded = withActual.reduce((sum, service) => sum + Math.max(0, service.cost || 0), 0)
  const pendingActual = services.filter(
    (service) => serviceIsComplete(service) && !serviceHasActualCost(service),
  )
  const stagedServices = services.filter((service) => (service.stages?.length ?? 0) > 0)
  const allStagedRecorded =
    stagedServices.length > 0 && stagedServices.every((service) => serviceHasActualCost(service))
  /** Until every staged service has an actual, compare only against those recorded. */
  const expectedCompared = allStagedRecorded ? expected : expectedRecorded
  return {
    expected,
    expectedCompared,
    actual,
    variance: actual - expectedCompared,
    recordedCount: withActual.length,
    serviceCount: services.length,
    pendingActual,
    allStagedRecorded,
    partial: withActual.length > 0 && !allStagedRecorded,
  }
}

export function openPunchCount(project: ProjectRecord) {
  return (project.punchList ?? []).filter((item) => item.status !== 'done').length
}
