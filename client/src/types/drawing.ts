export const DRAWING_TYPES = [
  'site',
  'housing',
  'landscape',
  'grading',
  'irrigation',
  'lighting',
  'planting',
  'details',
] as const

export type DrawingType = (typeof DRAWING_TYPES)[number]
export type DrawingStatus = 'pending_approval' | 'revision_requested' | 'approved'
/** A pending version that a newer upload replaced. Stored status stays pending. */
export type DrawingVersionStatus = DrawingStatus | 'replaced'

export const DRAWING_TYPE_OPTIONS: Array<{ value: DrawingType; label: string }> = [
  { value: 'site', label: 'Site' },
  { value: 'housing', label: 'Housing' },
  { value: 'landscape', label: 'Landscape' },
  { value: 'grading', label: 'Grading' },
  { value: 'irrigation', label: 'Irrigation' },
  { value: 'lighting', label: 'Lighting' },
  { value: 'planting', label: 'Planting' },
  { value: 'details', label: 'Details' },
]

export function drawingTypeLabel(type: string) {
  return DRAWING_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? type
}

export function drawingStatusLabel(status: DrawingVersionStatus) {
  if (status === 'approved') return 'Approved'
  if (status === 'revision_requested') return 'Revision requested'
  if (status === 'replaced') return 'Replaced'
  return 'Pending approval'
}

export interface DrawingPerson {
  _id: string
  firstName: string
  lastName: string
}

export function drawingPersonName(person?: DrawingPerson | null) {
  const name = `${person?.firstName ?? ''} ${person?.lastName ?? ''}`.trim()
  return name || 'Someone'
}

export interface DrawingSummary {
  _id: string
  name: string
  type: DrawingType
  status: DrawingStatus
  dueDate?: string
  overdue: boolean
  contractId?: string
  contractNumber?: string
  projectId?: string
  projectNumber?: string
  projectTitle?: string
  clientName: string
  currentVersionNumber: number
  contentType: string
  fileId: string
  fileName: string
  revisionRemark?: string
  updatedAt?: string
  uploadedBy?: DrawingPerson
  uploadedAt?: string
}

export interface DrawingVersion {
  number: number
  fileId: string
  fileName: string
  contentType: string
  note?: string
  status: DrawingVersionStatus
  uploadedBy: DrawingPerson
  uploadedAt: string
  decidedBy?: DrawingPerson
  decidedAt?: string
  revisionRemark?: string
}

export interface DrawingComment {
  _id: string
  versionNumber: number
  body: string
  author: DrawingPerson
  createdAt?: string
}

export interface DrawingDetail extends DrawingSummary {
  latestApprovedVersionNumber?: number
  versions: DrawingVersion[]
  comments: DrawingComment[]
}

export interface DrawingProjectRow {
  projectId: string
  projectNumber: string
  title: string
  clientName: string
  drawings: number
  pending: number
  approved: number
}

export interface DrawingWorkloadRow {
  userId: string
  name: string
  open: number
  pending: number
  revisions: number
}

export interface DrawingActivity {
  id: string
  kind: 'upload' | 'approve' | 'revision' | 'comment'
  userName: string
  at: string
  drawingName: string
  projectName: string
  text?: string
}

export interface DrawingDashboard {
  role: 'designer' | 'reviewer'
  cards: {
    assignedProjects?: number
    needsAction?: number
    waiting?: number
    pending?: number
    revisions?: number
    approvedThisMonth: number
    overdue?: number
  }
  needsAction: DrawingSummary[]
  projects?: DrawingProjectRow[]
  workload?: DrawingWorkloadRow[]
  dueDates: DrawingSummary[]
  activity: DrawingActivity[]
}
