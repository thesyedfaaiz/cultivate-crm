import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock,
  ChevronDown,
  Columns3,
  Eye,
  List,
  ListOrdered,
  DollarSign,
  Droplets,
  FileSignature,
  FileText,
  FolderKanban,
  HardHat,
  Hash,
  Layers3,
  LayoutDashboard,
  MoreHorizontal,
  ScrollText,
  Play,
  Plus,
  Shovel,
  Sparkles,
  Sprout,
  Tag,
  Trash2,
  Trees,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Field,
  IconButton,
  Input,
  Drawer,
  EmptyState,
  Modal,
  PageHeader,
  Panel,
  SectionCard,
  RecordSkeleton,
  Tabs,
  MultiSelect,
  ProgressDonut,
  Select,
  Stack,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { Upload } from 'lucide-react'
import { useFormDirty } from '../../hooks/useFormDirty'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { cn } from '../../lib/cn'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { isDesignOnlyProject } from '../../lib/designAccess'
import { formatDate } from '../../lib/formatDate'
import { formatWorkLabel } from '../../lib/workCatalog'
import {
  afterStageIdFromInsert,
  findSingleDragMove,
  reorderNeedsConfirmation,
  sortedProjectStages,
  stageInsertAfterValue,
  type StageInsertAfter,
} from '../../lib/stageReorder'
import { ProjectStageSequenceSelect } from '../../components/projects/ProjectStageSequenceSelect'
import { accessService, clientsService, paymentsService, projectsService, quotesService } from '../../services'
import { useDrawingTabCount } from '../../hooks/useDrawingTabCount'
import { tabCountFromPagedList, tabCountStatic } from '../../lib/tabCount'
import type { PaymentPage } from '../../services/payments.types'
import { ClientDocumentsTab } from '../clients/ClientDocumentsTab'
import type { ClientDocumentRecord } from '../../types/document'
import type { PaymentRecord } from '../../types/payment'
import type { QuoteRecord } from '../../types/quote'
import { ProjectPaymentsTab, type PaymentQuery, type PaymentSide } from './ProjectPaymentsTab'
import { ProjectSummary } from './ProjectSummary'
import { ProjectWarrantyCard } from './ProjectWarrantyCard'
import { ProjectRecurringBillingCard } from './ProjectRecurringBillingCard'
import { ProjectStageBoard } from './ProjectStageBoard'
import { DrawingsPage } from '../drawings/DrawingsPage'
import { ProjectJournalNotesEditor } from '../../components/projects/ProjectJournalNotesEditor'
import { journalNotesForSave, journalNotesFromProject } from '../../lib/projectJournalNotes'
import type { ProjectJournalNote } from '../../types/project'
import { StoredImage, StoredMedia } from '../../components/files/StoredFile'
import { useAuthStore } from '../../store/authStore'
import type { MemberRecord } from '../../types/auth'
import {
  PROJECT_STATUS_OPTIONS,
  STAGE_STATUS_OPTIONS,
  isStageLate,
  isStageScheduleDelayed,
  money,
  openPunchCount,
  projectClientName,
  projectContractLabel,
  projectCostSummary,
  projectProgress,
  peopleLabel,
  projectUserName,
  scheduleStatusLabel,
  serviceHasActualCost,
  serviceIsComplete,
  userIdOf,
  type ProjectRecord,
  type ProjectServiceItem,
  type ProjectServiceStage,
  type ProjectStatus,
  type PunchItem,
  type ScheduleStatus,
  type StageStatus,
} from '../../types/project'

function scheduleBadgeVariant(status?: ScheduleStatus) {
  switch (status) {
    case 'delayed':
      return 'danger' as const
    case 'at_risk':
      return 'warning' as const
    default:
      return 'success' as const
  }
}

function costVarianceLabel(expected: number, actual: number) {
  const delta = actual - expected
  if (Math.abs(delta) < 0.005) return { text: 'On budget', tone: 'success' as const }
  if (delta > 0) return { text: `Over by ${money(delta)}`, tone: 'warning' as const }
  return { text: `Cost saved ${money(Math.abs(delta))}`, tone: 'success' as const }
}

function statusVariant(status: ProjectRecord['status']) {
  switch (status) {
    case 'active':
      return 'success' as const
    case 'on_hold':
      return 'warning' as const
    case 'done':
      return 'muted' as const
    default:
      return 'forest' as const
  }
}

function memberLabel(member: MemberRecord) {
  const name = `${member.userId.firstName} ${member.userId.lastName}`.trim()
  return name || member.userId.email
}

function memberRoleLabel(member: MemberRecord) {
  const roles = (member.roleIds ?? []).map((role) => role.name).filter(Boolean)
  if (roles.length === 0) return member.isOwner ? 'Owner' : 'Staff'
  return roles.join(', ')
}

function memberStaffOptionLabel(member: MemberRecord) {
  return `${memberLabel(member)} - ${memberRoleLabel(member)}`
}

function stageVariant(status: StageStatus) {
  switch (status) {
    case 'done':
      return 'success' as const
    case 'in_progress':
      return 'forest' as const
    case 'review':
      return 'gold' as const
    default:
      return 'muted' as const
  }
}

function stageMark(name: string) {
  const value = name.toLowerCase()
  if (/dig|excav|demo|grad|prep/.test(value)) return Shovel
  if (/plant|irrig|lawn|garden|landscape|turf/.test(value)) return Sprout
  if (/tree|shrub/.test(value)) return Trees
  if (/pool|water|plumb/.test(value)) return Droplets
  if (/clean|finish|final|handover/.test(value)) return Sparkles
  return Layers3
}

function StageStatusPill({ status }: { status: StageStatus }) {
  const label = STAGE_STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status
  const icon =
    status === 'done' ? (
      <Check className="size-3" />
    ) : status === 'in_progress' ? (
      <Play className="size-3" />
    ) : status === 'review' ? (
      <Eye className="size-3" />
    ) : (
      <Circle className="size-3" />
    )
  return (
    <Badge variant={stageVariant(status)} icon={icon}>
      {label}
    </Badge>
  )
}


function StaffFaces({ users }: { users: ProjectServiceStage['assignedUserIds'] }) {
  const people = (users ?? []).filter((user): user is NonNullable<typeof user> => Boolean(user))
  const shown = people.slice(0, 3)
  const extra = people.length - shown.length
  if (people.length === 0) return <span className="text-sm text-muted">—</span>
  return (
    <div className="flex items-center">
      {shown.map((user, index) => (
        <span key={userIdOf(user) || projectUserName(user)} title={projectUserName(user)} className={index > 0 ? '-ml-2' : ''}>
          <Avatar
            name={projectUserName(user)}
            size="sm"
            className="size-7 text-[10px] ring-2 ring-white dark:ring-cream-100"
          />
        </span>
      ))}
      {extra > 0 ? (
        <span className="-ml-2 inline-flex size-7 items-center justify-center rounded-full bg-gold-500/25 text-[10px] font-bold text-gold-800 ring-2 ring-white dark:text-gold-200 dark:ring-cream-100">
          +{extra}
        </span>
      ) : null}
    </div>
  )
}

export function ProjectDetailPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('projects.manage')
  const canStages = hasPermission('stages.manage')
  const canPhotos = canStages || hasPermission('media.upload')
  const photoInput = useRef<HTMLInputElement>(null)
  const photoTarget = useRef<{ serviceId: string; stageId: string } | null>(null)
  const completeFileInput = useRef<HTMLInputElement>(null)
  const canAssign = hasPermission('projects.assign')
  const canEditDocuments =
    hasPermission('clients.update') ||
    hasPermission('drawings.upload') ||
    hasPermission('media.upload')
  const canPickPeople = hasPermission('projects.assign') || hasPermission('users.view')
  const canSeeQuotes = hasPermission('quotes.view')
  const canSeeContracts = hasPermission('contracts.view')
  const canViewCosts = hasPermission('costs.view') || hasPermission('costs.manage')
  const canManageCosts = hasPermission('costs.manage')
  const canViewPayments = hasPermission('payments.view')
  const canRecordPayments = hasPermission('payments.record')
  const canDrawings = hasPermission('drawings.view')
  const designOnly = isDesignOnlyProject(hasPermission)

  const [project, setProject] = useState<ProjectRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [expandedStageMedia, setExpandedStageMedia] = useState<{
    fileId: string
    name: string
  } | null>(null)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [actualCostDrafts, setActualCostDrafts] = useState<Record<string, string>>({})
  const [savingCostId, setSavingCostId] = useState('')

  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<ProjectStatus>('active')
  const [journalNotes, setJournalNotes] = useState<ProjectJournalNote[]>([])
  const [startDate, setStartDate] = useState('')
  const [targetCompletionDate, setTargetCompletionDate] = useState('')
  const [managerId, setManagerId] = useState('')
  const [designerIds, setDesignerIds] = useState<string[]>([])
  const [people, setPeople] = useState<MemberRecord[]>([])
  const [peopleReady, setPeopleReady] = useState(false)
  const projectForm = useMemo(
    () => ({
      title,
      status,
      journalNotes,
      startDate,
      targetCompletionDate,
      managerId,
      designerIds,
    }),
    [title, status, journalNotes, startDate, targetCompletionDate, managerId, designerIds],
  )
  const { dirty: projectDirty, syncBaseline: syncProjectBaseline } = useFormDirty(projectForm)

  const [stageTarget, setStageTarget] = useState<{ serviceId: string; stageId: string } | null>(null)
  const [stageDraft, setStageDraft] = useState({
    name: '',
    weight: '',
    status: 'not_started' as StageStatus,
    dueDate: '',
    notes: '',
    assignedUserIds: [] as string[],
    insertAfter: 'end' as StageInsertAfter,
  })
  const stageInsertAfterInitial = useRef<StageInsertAfter>('end')
  const [stageReorderConfirm, setStageReorderConfirm] = useState<{
    serviceId: string
    stageIds: string[]
    previousIds: string[]
  } | null>(null)
  const [addStageForServiceId, setAddStageForServiceId] = useState<string | null>(null)
  const [addStageForm, setAddStageForm] = useState({
    name: '',
    weight: '',
    status: 'not_started' as StageStatus,
    dueDate: '',
    notes: '',
    assignedUserIds: [] as string[],
    /** `end` = omit afterStageId; `start` or stage id otherwise */
    insertAfter: 'end' as 'start' | 'end' | string,
  })
  const [deleteStageTarget, setDeleteStageTarget] = useState<{
    serviceId: string
    stageId: string
    name: string
    weight: number
    hasMedia: boolean
    status: StageStatus
  } | null>(null)
  const [stageMenu, setStageMenu] = useState<{
    serviceId: string
    stageId: string
    top: number
    left: number
  } | null>(null)
  const [mediaTarget, setMediaTarget] = useState<{
    serviceId: string
    stageId: string
    photoId: string
    name: string
  } | null>(null)
  const [advancingStageKey, setAdvancingStageKey] = useState('')
  const [completeTarget, setCompleteTarget] = useState<{
    serviceId: string
    stage: ProjectServiceStage
  } | null>(null)
  const [completeSelectedIds, setCompleteSelectedIds] = useState<string[]>([])
  const [completeUploading, setCompleteUploading] = useState(false)
  const [punchOpen, setPunchOpen] = useState(false)
  const [punchForm, setPunchForm] = useState({ description: '', assignedToUserId: '' })
  const [tab, setTab] = useState(() => {
    const raw = searchParams.get('tab') || 'overview'
    return raw === 'drawings' ? 'design' : raw
  })
  const [openServiceIds, setOpenServiceIds] = useState<string[] | null>(null)
  const [stageView, setStageView] = useState<'list' | 'kanban'>('list')
  const [paymentSide, setPaymentSide] = useState<PaymentSide>(() =>
    searchParams.get('pay') === 'partner' ? 'partner' : 'client',
  )
  const [paymentQuery, setPaymentQuery] = useState<PaymentQuery>({
    method: '',
    partnerType: '',
    trade: '',
    q: '',
  })
  const payments = usePagedList<PaymentRecord, PaymentPage>({
    enabled: Boolean(projectId) && canViewPayments,
    filters: { projectId, paymentSide, paymentQuery },
    load: (paging) =>
      paymentsService.list({
        projectId,
        direction: paymentSide,
        method: paymentQuery.method || undefined,
        partnerType: paymentQuery.partnerType || undefined,
        trade: paymentQuery.trade || undefined,
        q: paymentQuery.q || undefined,
        ...paging,
      }),
  })
  const designTab = useDrawingTabCount({
    enabled: Boolean(projectId) && canDrawings,
    projectId,
  })

  function changePaymentSide(next: PaymentSide) {
    setPaymentSide(next)
    setPaymentQuery({ method: '', partnerType: '', trade: '', q: '' })
  }

  async function load() {
    setLoading(true)
    try {
      const next = await projectsService.get(projectId)
      const nextStatus = next.status === 'done' ? 'done' : next.status
      const nextJournalNotes = journalNotesFromProject(next)
      const nextStart = next.startDate ? next.startDate.slice(0, 10) : ''
      const nextTarget = next.targetCompletionDate ? next.targetCompletionDate.slice(0, 10) : ''
      const nextManager = userIdOf(next.projectManagerUserId)
      const nextDesigners = (next.designerUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean)
      setProject(next)
      setDesignerIds(nextDesigners)
      setTitle(next.title)
      setStatus(nextStatus)
      setJournalNotes(nextJournalNotes)
      setStartDate(nextStart)
      setTargetCompletionDate(nextTarget)
      setManagerId(nextManager)
      syncProjectBaseline({
        title: next.title,
        status: nextStatus,
        journalNotes: nextJournalNotes,
        startDate: nextStart,
        targetCompletionDate: nextTarget,
        managerId: nextManager,
        designerIds: nextDesigners,
      })
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
      setProject(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setOpenServiceIds(null)
    void load()
  }, [projectId])

  useEffect(() => {
    const raw = searchParams.get('tab') || 'overview'
    setTab(raw === 'drawings' ? 'design' : raw)
  }, [searchParams])

  function onTabChange(next: string) {
    setTab(next)
    if (next === 'overview') setSearchParams({}, { replace: true })
    else setSearchParams({ tab: next }, { replace: true })
  }

  useEffect(() => {
    if (!designOnly) return
    if (['quote', 'contract', 'stages', 'payments', 'punch'].includes(tab)) onTabChange('overview')
  }, [designOnly, tab])

  useEffect(() => {
    if (!canPickPeople) return
    let cancelled = false
    void accessService.listAssignees()
      .then((rows) => {
        if (cancelled) return
        setPeople(
          rows
            .filter((member) => member.status === 'active' && member.userId.status === 'active')
            .sort((a, b) => memberLabel(a).localeCompare(memberLabel(b))),
        )
        setPeopleReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setPeople([])
        setPeopleReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [canPickPeople])

  const projectManagerOptions = useMemo(
    () =>
      people.filter((member) =>
        member.roleIds.some((role) => role.systemKey === 'project_manager'),
      ),
    [people],
  )

  const sortedServices = useMemo(() => {
    if (!project) return []
    return [...project.services].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  }, [project])

  const addStageExistingStages = useMemo(() => {
    if (!project || !addStageForServiceId) return []
    const service = project.services.find((item) => item._id === addStageForServiceId)
    if (!service) return []
    return [...service.stages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  }, [project, addStageForServiceId])

  function serviceIsOpen(serviceId: string) {
    if (openServiceIds) return openServiceIds.includes(serviceId)
    return sortedServices[0]?._id === serviceId
  }

  function toggleService(serviceId: string) {
    setOpenServiceIds((current) => {
      const base = current ?? (sortedServices[0] ? [sortedServices[0]._id] : [])
      return base.includes(serviceId) ? base.filter((id) => id !== serviceId) : [...base, serviceId]
    })
  }

  const contractId = !project
    ? undefined
    : typeof project.contractId === 'string'
      ? project.contractId
      : project.contractId._id
  const projectClientId = !project
    ? ''
    : typeof project.clientId === 'string'
      ? project.clientId
      : project.clientId._id
  const projectQuoteId = !project
    ? ''
    : typeof project.quoteId === 'string'
      ? project.quoteId
      : project.quoteId._id
  const [linkedQuote, setLinkedQuote] = useState<QuoteRecord | null>(null)
  useEffect(() => {
    if (!projectQuoteId) {
      setLinkedQuote(null)
      return
    }
    let cancelled = false
    void quotesService
      .get(projectQuoteId)
      .then((quote) => {
        if (!cancelled) setLinkedQuote(quote)
      })
      .catch(() => {
        if (!cancelled) setLinkedQuote(null)
      })
    return () => {
      cancelled = true
    }
  }, [projectQuoteId])
  const projectDocuments = usePagedList<ClientDocumentRecord>({
    enabled: Boolean(projectClientId),
    filters: { projectClientId, projectId },
    load: (paging) => clientsService.listDocuments(projectClientId, { ...paging, projectId }),
  })

  async function saveProject(event: FormEvent) {
    event.preventDefault()
    if (!canManage || !project || project.status === 'done' || !projectDirty) return
    setSaving(true)
    setError('')
    try {
      const saved = await projectsService.update(projectId, {
        title,
        status: status === 'done' ? undefined : status,
        journalNotes: journalNotesForSave(journalNotes),
        startDate: startDate || null,
        targetCompletionDate: targetCompletionDate || null,
          ...(canAssign &&
          managerId &&
          managerId !== userIdOf(project.projectManagerUserId)
            ? { projectManagerUserId: managerId }
            : {}),
        ...(canAssign ? { designerUserIds: designerIds } : {}),
      })
      setDesignerIds((saved.designerUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean))
      const nextManager = userIdOf(saved.projectManagerUserId)
      setProject(saved)
      setTitle(saved.title)
      setStatus(saved.status === 'done' ? 'done' : saved.status)
      setJournalNotes(journalNotesFromProject(saved))
      setStartDate(saved.startDate ? saved.startDate.slice(0, 10) : '')
      setTargetCompletionDate(
        saved.targetCompletionDate ? saved.targetCompletionDate.slice(0, 10) : '',
      )
      setManagerId(nextManager)
      syncProjectBaseline({
        title: saved.title,
        status: saved.status === 'done' ? 'done' : saved.status,
        journalNotes: journalNotesFromProject(saved),
        startDate: saved.startDate ? saved.startDate.slice(0, 10) : '',
        targetCompletionDate: saved.targetCompletionDate
          ? saved.targetCompletionDate.slice(0, 10)
          : '',
        managerId: nextManager,
        designerIds: (saved.designerUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean),
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function openStage(serviceId: string, stage: ProjectServiceStage) {
    setStageMenu(null)
    setStageTarget({ serviceId, stageId: stage._id })
    const service = project?.services.find((item) => item._id === serviceId)
    const insertAfter = service
      ? stageInsertAfterValue(service.stages, stage._id)
      : ('end' as StageInsertAfter)
    stageInsertAfterInitial.current = insertAfter
    setStageDraft({
      name: stage.name,
      weight: String(stage.weight),
      status: stage.status,
      dueDate: stage.dueDate ? stage.dueDate.slice(0, 10) : '',
      notes: stage.notes ?? '',
      assignedUserIds: (stage.assignedUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean),
      insertAfter,
    })
    setModalError('')
  }

  function openAddStage(service: ProjectServiceItem) {
    const used = service.stages.reduce((sum, stage) => sum + (Number(stage.weight) || 0), 0)
    const remaining = 100 - used
    const equalShare = Math.max(1, Math.floor(100 / (service.stages.length + 1)))
    const maxWeight = Math.max(1, 100 - service.stages.length)
    const suggested =
      remaining >= 1 && remaining <= maxWeight ? remaining : Math.min(equalShare, maxWeight)
    setAddStageForServiceId(service._id)
    setAddStageForm({
      name: '',
      weight: String(suggested),
      status: 'not_started',
      dueDate: '',
      notes: '',
      assignedUserIds: [],
      insertAfter: 'end',
    })
    setModalError('')
  }

  async function saveStage(event: FormEvent) {
    event.preventDefault()
    if (!stageTarget || !canStages) return
    const service = project?.services.find((item) => item._id === stageTarget.serviceId)
    const canStructure = Boolean(service && !serviceHasActualCost(service))
    const name = stageDraft.name.trim()
    const weight = Number(stageDraft.weight)
    if (canStructure) {
      if (!name) {
        setModalError('Stage name is required.')
        return
      }
      if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
        setModalError('Weight must be a whole number from 1 to 100.')
        return
      }
    }
    const positionChanged =
      canStructure && stageDraft.insertAfter !== stageInsertAfterInitial.current
    setModalError('')
    setSaving(true)
    try {
      setProject(
        await projectsService.updateStage(projectId, stageTarget.serviceId, stageTarget.stageId, {
          ...(canStructure ? { name, weight } : {}),
          status: stageDraft.status,
          dueDate: stageDraft.dueDate || null,
          notes: stageDraft.notes,
          ...(canPickPeople ? { assignedUserIds: stageDraft.assignedUserIds } : {}),
          ...(positionChanged
            ? { afterStageId: afterStageIdFromInsert(stageDraft.insertAfter) }
            : {}),
        }),
      )
      setStageTarget(null)
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function saveNewStage(event: FormEvent) {
    event.preventDefault()
    if (!addStageForServiceId || !canStages) return
    const name = addStageForm.name.trim()
    const weight = Number(addStageForm.weight)
    if (!name) {
      setModalError('Stage name is required.')
      return
    }
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      setModalError('Weight must be a whole number from 1 to 100.')
      return
    }
    setModalError('')
    setSaving(true)
    try {
      const afterStageId =
        addStageForm.insertAfter === 'end'
          ? undefined
          : addStageForm.insertAfter === 'start'
            ? 'start'
            : addStageForm.insertAfter
      const next = await projectsService.addStage(projectId, addStageForServiceId, {
        name,
        weight,
        status: addStageForm.status,
        dueDate: addStageForm.dueDate || null,
        notes: addStageForm.notes,
        ...(afterStageId !== undefined ? { afterStageId } : {}),
        ...(canPickPeople ? { assignedUserIds: addStageForm.assignedUserIds } : {}),
      })
      setProject(next)
      const serviceId = addStageForServiceId
      setAddStageForServiceId(null)
      const created = next.services
        .find((service) => service._id === serviceId)
        ?.stages.slice()
        .sort((a, b) => (b.sortOrder ?? 0) - (a.sortOrder ?? 0))
        .find((stage) => stage.name === name)
      if (created) openStage(serviceId, created)
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function confirmDeleteStage() {
    if (!deleteStageTarget || !canStages) return
    setSaving(true)
    setError('')
    try {
      setProject(
        await projectsService.deleteStage(
          projectId,
          deleteStageTarget.serviceId,
          deleteStageTarget.stageId,
        ),
      )
      if (stageTarget?.stageId === deleteStageTarget.stageId) setStageTarget(null)
      setDeleteStageTarget(null)
    } catch (err) {
      setError(getErrorMessage(err))
      setDeleteStageTarget(null)
    } finally {
      setSaving(false)
    }
  }

  function pickPhoto(serviceId: string, stageId: string) {
    photoTarget.current = { serviceId, stageId }
    photoInput.current?.click()
  }

  function openCompleteStage(serviceId: string, stage: ProjectServiceStage) {
    const photos = stage.photos ?? []
    setCompleteTarget({ serviceId, stage })
    setCompleteSelectedIds(
      photos
        .filter((photo) => !/\.(mp4|webm|mov)$/i.test(photo.name))
        .map((photo) => photo.fileId),
    )
    setModalError('')
  }

  async function advanceStageStatus(
    serviceId: string,
    stage: ProjectServiceStage,
    nextStatus: StageStatus,
    notifyMediaFileIds?: string[],
  ) {
    if (!canStages || !project || project.status === 'done' || project.recurringBilling?.enabled) {
      return
    }
    const key = `${serviceId}:${stage._id}`
    setAdvancingStageKey(key)
    setError('')
    setModalError('')
    try {
      setProject(
        await projectsService.updateStage(projectId, serviceId, stage._id, {
          status: nextStatus,
          ...(nextStatus === 'done' && notifyMediaFileIds
            ? { notifyMediaFileIds }
            : {}),
        }),
      )
      if (nextStatus === 'done') {
        setCompleteTarget(null)
        setCompleteSelectedIds([])
      }
    } catch (err) {
      const message = getErrorMessage(err)
      if (completeTarget) setModalError(message)
      else setError(message)
    } finally {
      setAdvancingStageKey('')
    }
  }

  async function uploadStagePhotoFiles(
    serviceId: string,
    stageId: string,
    files: File[],
  ): Promise<ProjectRecord> {
    let next = project!
    for (const file of files) {
      next = await projectsService.addStagePhoto(projectId, serviceId, stageId, file)
    }
    return next
  }

  async function onCompleteModalUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? [...event.target.files] : []
    event.target.value = ''
    if (files.length === 0 || !completeTarget) return
    setCompleteUploading(true)
    setModalError('')
    const existingFileIds = new Set(
      (completeTarget.stage.photos ?? []).map((photo) => photo.fileId),
    )
    try {
      const next = await uploadStagePhotoFiles(
        completeTarget.serviceId,
        completeTarget.stage._id,
        files,
      )
      setProject(next)
      const service = next.services.find((item) => item._id === completeTarget.serviceId)
      const stage = service?.stages.find((item) => item._id === completeTarget.stage._id)
      if (stage) {
        setCompleteTarget({ serviceId: completeTarget.serviceId, stage })
        const addedIds = (stage.photos ?? [])
          .filter((photo) => !existingFileIds.has(photo.fileId))
          .filter((photo) => !/\.(mp4|webm|mov)$/i.test(photo.name))
          .map((photo) => photo.fileId)
        if (addedIds.length > 0) {
          setCompleteSelectedIds((current) => [...new Set([...current, ...addedIds])])
        }
      }
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setCompleteUploading(false)
    }
  }

  async function onPhotoPicked(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? [...event.target.files] : []
    const target = photoTarget.current
    event.target.value = ''
    if (files.length === 0 || !target) return
    setPhotoUploading(true)
    setError('')
    setModalError('')
    try {
      setProject(await uploadStagePhotoFiles(target.serviceId, target.stageId, files))
    } catch (err) {
      const message = getErrorMessage(err)
      if (stageTarget) setModalError(message)
      else setError(message)
    } finally {
      setPhotoUploading(false)
    }
  }

  async function removePhoto(serviceId: string, stageId: string, photoId: string) {
    setSaving(true)
    setError('')
    try {
      setProject(await projectsService.removeStagePhoto(projectId, serviceId, stageId, photoId))
    } catch (err) {
      const message = getErrorMessage(err)
      if (stageTarget) setModalError(message)
      else setError(message)
    } finally {
      setMediaTarget(null)
      setSaving(false)
    }
  }

  async function addPunch(event: FormEvent) {
    event.preventDefault()
    setModalError('')
    setSaving(true)
    try {
      setProject(
        await projectsService.addPunchItem(projectId, {
          description: punchForm.description,
          assignedToUserId: punchForm.assignedToUserId || undefined,
        }),
      )
      setPunchOpen(false)
      setPunchForm({ description: '', assignedToUserId: '' })
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function markPunchStatus(itemId: string, status: PunchItem['status']) {
    setSaving(true)
    setError('')
    try {
      setProject(await projectsService.updatePunchItem(projectId, itemId, { status }))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function closeProject() {
    if (!canManage) return
    setSaving(true)
    setError('')
    try {
      setProject(await projectsService.close(projectId))
      setStatus('done')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function actualCostDraftValue(service: ProjectServiceItem) {
    if (actualCostDrafts[service._id] !== undefined) return actualCostDrafts[service._id]
    if (serviceHasActualCost(service)) return String(service.actualCost)
    return ''
  }

  function applyLocalStageOrder(serviceId: string, stageIds: string[]) {
    setProject((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        services: prev.services.map((service) => {
          if (service._id !== serviceId) return service
          const byId = new Map(service.stages.map((stage) => [stage._id, stage]))
          const stages = stageIds
            .map((id, sortOrder) => {
              const stage = byId.get(id)
              return stage ? { ...stage, sortOrder } : null
            })
            .filter(Boolean) as ProjectServiceStage[]
          return stages.length === service.stages.length ? { ...service, stages } : service
        }),
      }
    })
  }

  async function commitStageReorder(
    serviceId: string,
    stageIds: string[],
    previousIds?: string[],
  ) {
    setSaving(true)
    setError('')
    try {
      setProject(await projectsService.reorderStages(projectId, serviceId, { stageIds }))
      setStageReorderConfirm(null)
    } catch (err) {
      setError(getErrorMessage(err))
      if (previousIds) applyLocalStageOrder(serviceId, previousIds)
      setStageReorderConfirm(null)
    } finally {
      setSaving(false)
    }
  }

  function requestStageReorder(service: ProjectServiceItem, ordered: ProjectServiceStage[]) {
    if (!canStages || !stageEditable || serviceHasActualCost(service)) return
    const before = sortedProjectStages(service.stages)
    const beforeIds = before.map((stage) => stage._id)
    const afterIds = ordered.map((stage) => stage._id)
    if (beforeIds.join(',') === afterIds.join(',')) return
    applyLocalStageOrder(service._id, afterIds)
    const move = findSingleDragMove(beforeIds, afterIds)
    if (move && reorderNeedsConfirmation(before, move.from, move.to)) {
      setStageReorderConfirm({
        serviceId: service._id,
        stageIds: afterIds,
        previousIds: beforeIds,
      })
      return
    }
    void commitStageReorder(service._id, afterIds, beforeIds)
  }

  function cancelStageReorder() {
    if (stageReorderConfirm) {
      applyLocalStageOrder(stageReorderConfirm.serviceId, stageReorderConfirm.previousIds)
    }
    setStageReorderConfirm(null)
  }

  async function saveServiceActualCost(service: ProjectServiceItem) {
    if (!canManageCosts || !project || project.status === 'done') return
    const raw = actualCostDraftValue(service).trim()
    const actualCost = Number(raw)
    if (!Number.isFinite(actualCost) || actualCost < 0) {
      setError('Enter a valid actual cost of zero or more.')
      return
    }
    setSavingCostId(service._id)
    setError('')
    try {
      const next = await projectsService.updateServiceActualCost(projectId, service._id, actualCost)
      setProject(next)
      setActualCostDrafts((current) => {
        const nextDrafts = { ...current }
        delete nextDrafts[service._id]
        return nextDrafts
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingCostId('')
    }
  }

  function stageColumns(service: ProjectServiceItem): Array<DataTableColumn<ProjectServiceStage>> {
    const rows = [...service.stages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    return [
    {
      id: 'index',
      header: '#',
      className: 'w-14',
      cell: (stage) => (
        <span className="inline-flex size-7 items-center justify-center rounded-lg bg-gold-500/15 text-xs font-bold text-gold-800 dark:text-gold-200">
          {rows.findIndex((item) => item._id === stage._id) + 1}
        </span>
      ),
    },
    {
      id: 'name',
      header: 'Stage',
      cell: (stage) => {
        const Icon = stageMark(stage.name)
        return (
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-forest-500/15 text-forest-700 dark:text-forest-300">
              <Icon className="size-4" />
            </span>
            <strong className="text-ink">{stage.name}</strong>
          </div>
        )
      },
    },
    {
      id: 'staff',
      header: 'Assigned staff',
      cell: (stage) => <StaffFaces users={stage.assignedUserIds} />,
    },
    {
      id: 'due',
      header: 'Due date',
      className: 'whitespace-nowrap',
      cell: (stage) => (
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="size-4 text-muted" />
          <span>{formatDate(stage.dueDate)}</span>
          {isStageLate(stage) ? (
            <Badge variant="warning" icon={<Clock className="size-3" />}>
              Late
            </Badge>
          ) : null}
          {isStageScheduleDelayed(stage) ? (
            <Badge variant="danger" icon={<Clock className="size-3" />}>
              Delayed
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'whitespace-nowrap',
      cell: (stage) => {
        const canAdvance =
          canStages &&
          project?.status !== 'done' &&
          !project?.recurringBilling?.enabled &&
          stage.status !== 'done'
        const advancing = advancingStageKey === `${service._id}:${stage._id}`
        const nextStatus =
          stage.status === 'not_started' ? 'in_progress' : stage.status === 'in_progress' ? 'review' : 'done'
        const nextLabel =
          stage.status === 'not_started'
            ? 'Start stage'
            : stage.status === 'in_progress'
              ? 'Move to review'
              : 'Complete stage'
        return (
          <div className="flex items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
            <StageStatusPill status={stage.status} />
            {canAdvance ? (
              <IconButton
                tone="brand"
                aria-label={advancing ? 'Updating status' : nextLabel}
                title={nextLabel}
                disabled={advancing || saving}
                onClick={() => {
                  if (nextStatus === 'done') openCompleteStage(service._id, stage)
                  else void advanceStageStatus(service._id, stage, nextStatus)
                }}
              >
                {stage.status === 'not_started' ? (
                  <Play className="size-3.5 fill-current" />
                ) : stage.status === 'in_progress' ? (
                  <Eye className="size-3.5" />
                ) : (
                  <Check className="size-3.5" strokeWidth={3} />
                )}
              </IconButton>
            ) : null}
          </div>
        )
      },
    },
    {
      id: 'weight',
      header: 'Weight',
      className: 'w-28',
      cell: (stage) => (
        <span className="text-sm font-semibold tabular-nums text-ink">{stage.weight}%</span>
      ),
    },
    {
      id: 'photo',
      header: 'Media',
      className: 'w-20',
      cell: (stage) => {
        const photo = stage.photos?.[0]
        const extra = (stage.photos?.length ?? 0) - 1
        if (!photo) {
          return (
            <span className="inline-flex size-10 items-center justify-center rounded-lg border border-dashed border-line text-muted dark:border-white/15">
              <Camera className="size-4" />
            </span>
          )
        }
        return (
          <span className="relative inline-flex">
            <StoredImage fileId={photo.fileId} alt={photo.name} className="size-10 rounded-lg object-cover" />
            {extra > 0 ? (
              <span className="absolute -right-1 -bottom-1 rounded-full bg-ink px-1 text-[10px] font-bold text-white">
                +{extra}
              </span>
            ) : null}
          </span>
        )
      },
    },
    {
      id: 'actions',
      header: '',
      // Fixed fit tables clip a size-8 button in w-12; keep room + visible overflow.
      className: 'w-20 overflow-visible px-3',
      headerClassName: 'w-20 px-3',
      cell: (stage) => (
        <IconButton
          aria-label={`Actions for ${stage.name}`}
          onClick={(event) => {
            event.stopPropagation()
            const rect = event.currentTarget.getBoundingClientRect()
            const menuWidth = 176
            const itemCount =
              1 +
              (canPhotos && project?.status !== 'done' ? 1 : 0) +
              (stageEditable &&
              !serviceHasActualCost(service) &&
              service.stages.length > 1
                ? 1
                : 0)
            const menuHeight = 8 + itemCount * 36
            const gap = 6
            let top = rect.bottom + gap
            if (top + menuHeight > window.innerHeight - 8) {
              top = Math.max(8, rect.top - gap - menuHeight)
            }
            let left = rect.right - menuWidth
            left = Math.min(Math.max(8, left), window.innerWidth - menuWidth - 8)
            setStageMenu((current) =>
              current?.stageId === stage._id
                ? null
                : { serviceId: service._id, stageId: stage._id, top, left },
            )
          }}
        >
          <MoreHorizontal className="size-4" />
        </IconButton>
      ),
    },
  ]
  }

  const punchColumns: Array<DataTableColumn<PunchItem>> = [
    {
      id: 'description',
      header: 'Item',
      cell: (item) => item.description,
    },
    {
      id: 'assigned',
      header: 'Assigned',
      className: 'w-48',
      cell: (item) =>
        canManage && canPickPeople && project?.status !== 'done' && item.status !== 'done' ? (
          <Select
            leadingIcon={<Users className="size-4" />}
            value={userIdOf(item.assignedToUserId)}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) =>
              void (async () => {
                setSaving(true)
                setError('')
                try {
                  setProject(
                    await projectsService.updatePunchItem(projectId, item._id, {
                      assignedToUserId: event.target.value || null,
                    }),
                  )
                } catch (err) {
                  setError(getErrorMessage(err))
                } finally {
                  setSaving(false)
                }
              })()
            }
          >
            <option value="">Unassigned</option>
            {people.map((member) => (
              <option key={member.userId._id} value={member.userId._id}>
                {memberLabel(member)}
              </option>
            ))}
          </Select>
        ) : (
          projectUserName(item.assignedToUserId)
        ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (item) => (
        <Badge variant={item.status === 'done' ? 'success' : 'warning'}>
          {item.status === 'done' ? 'Done' : 'Open'}
        </Badge>
      ),
    },
    createdAtColumn<PunchItem>(),
    {
      id: 'actions',
      header: '',
      className: 'w-36',
      cell: (item) =>
        item.status !== 'done' && canManage && project?.status !== 'done' ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={(event) => {
              event.stopPropagation()
              void markPunchStatus(item._id, 'done')
            }}
          >
            <Check className="size-3.5" />
            Mark done
          </Button>
        ) : null,
    },
  ]

  if (loading && !project) {
    return (
      <RecordSkeleton
        layout="detail"
        breadcrumbs={[crumb.crm, crumb.projects, crumb.here('Project')]}
        icon={<FolderKanban className="size-5" />}
        title="Project"
        description="Project overview, services, and documents."
      />
    )
  }

  if (!project) {
    return (
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.projects, crumb.here('Not found')]}
        title="Project not found"
        description={error || 'This project may have been archived.'}
      />
    )
  }

  const progress = projectProgress(project)
  const selectedService = stageTarget
    ? sortedServices.find((service) => service._id === stageTarget.serviceId) ?? null
    : null
  const selectedStage = selectedService?.stages.find((stage) => stage._id === stageTarget?.stageId) ?? null
  const stageEditable = canStages && project.status !== 'done' && !project.recurringBilling?.enabled
  const menuService = stageMenu
    ? sortedServices.find((service) => service._id === stageMenu.serviceId)
    : undefined
  const menuStage = menuService?.stages.find((stage) => stage._id === stageMenu?.stageId)
  const stageViewSwitch = (
    <div
      className="inline-flex items-center rounded-lg border border-line bg-white p-0.5 shadow-sm dark:border-white/15 dark:bg-white/5"
      role="group"
      aria-label="Stage view"
    >
      <button
        type="button"
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-semibold',
          stageView === 'list' ? 'bg-brand text-white shadow-sm' : 'text-muted',
        )}
        aria-pressed={stageView === 'list'}
        onClick={() => setStageView('list')}
      >
        <List className="size-4" />
        List
      </button>
      <button
        type="button"
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-semibold',
          stageView === 'kanban' ? 'bg-brand text-white shadow-sm' : 'text-muted',
        )}
        aria-pressed={stageView === 'kanban'}
        onClick={() => setStageView('kanban')}
      >
        <Columns3 className="size-4" />
        Kanban
      </button>
    </div>
  )
  const openPunch = openPunchCount(project)
  const projectStages = project.services.flatMap((service) => service.stages)
  const costSummary = projectCostSummary(project)
  const missingActualCosts = costSummary.pendingActual
  const stagesComplete =
    projectStages.length > 0 && projectStages.every((stage) => stage.status === 'done')
  const actualsReady =
    project.recurringBilling?.enabled ||
    (stagesComplete && missingActualCosts.length === 0)
  const canClose =
    canManage &&
    project.status !== 'done' &&
    (project.recurringBilling?.enabled || stagesComplete) &&
    actualsReady &&
    openPunch === 0
  const closeBlockedReason = (() => {
    if (project.status === 'done' || project.recurringBilling?.enabled) return ''
    if (!stagesComplete) return 'Close-out requires every service stage done and an empty punch list.'
    if (missingActualCosts.length > 0) {
      return `Record actual cost for: ${missingActualCosts.map((service) => service.name).join(', ')}.`
    }
    if (openPunch > 0) return 'Clear the punch list before closing the project.'
    return ''
  })()

  return (
    <Stack className="cultivate-reveal gap-5">
      <input
        ref={photoInput}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
        className="hidden"
        onChange={(event) => void onPhotoPicked(event)}
      />
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.projects, crumb.here(project.projectNumber)]}
          icon={<FolderKanban className="size-5" />}
          title={project.title}
          description={
            designOnly
              ? projectClientName(project)
              : `${projectClientName(project)} · from ${projectContractLabel(project)}`
          }
          onRefresh={() => void load()}
          refreshing={loading}
          actions={
            <>
              {contractId && canSeeContracts ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/app/contracts/${contractId}`)}
                >
                  View contract
                </Button>
              ) : null}
              {canManage && project.status !== 'done' ? (
                <Button type="button" variant="secondary" disabled={!canClose || saving} onClick={() => void closeProject()}>
                  <CheckCircle2 className="size-4" />
                  Close project
                </Button>
              ) : null}
            </>
          }
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant={statusVariant(project.status)}>
            {PROJECT_STATUS_OPTIONS.find((item) => item.value === project.status)?.label}
          </Badge>
          <Badge
            variant={scheduleBadgeVariant(project.scheduleStatus)}
            icon={<Clock className="size-3" />}
          >
            {scheduleStatusLabel(project.scheduleStatus)}
          </Badge>
          <Badge variant="forest">{project.projectNumber}</Badge>
          {canViewCosts ? <Badge variant="gold">Expected cost {money(project.budget)}</Badge> : null}
          {canViewCosts && costSummary.recordedCount > 0 ? (
            <Badge variant={costSummary.variance > 0.005 ? 'warning' : 'success'}>
              Actual {money(costSummary.actual)}
            </Badge>
          ) : null}
          {designOnly ? null : <Badge variant="muted">Progress {progress}%</Badge>}
          {!designOnly && openPunch > 0 ? <Badge variant="warning">{openPunch} punch open</Badge> : null}
        </div>
        {(project.scheduleSlipDays ?? 0) > 0 ? (
          <Alert variant="warning" persistent className="mt-3">
            Schedule slipped +{project.scheduleSlipDays} day
            {project.scheduleSlipDays === 1 ? '' : 's'} — later stage dates and the target completion
            moved forward automatically.
          </Alert>
        ) : null}
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      <Tabs
        items={[
          { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="size-4" /> },
          ...(designOnly || !canSeeQuotes
            ? []
            : [{ id: 'quote', label: 'Quote', icon: <FileText className="size-4" /> }]),
          ...(designOnly || !canSeeContracts
            ? []
            : [{ id: 'contract', label: 'Contract', icon: <FileSignature className="size-4" /> }]),
          ...(designOnly
            ? []
            : [
                {
                  id: 'stages',
                  label: 'Services',
                  count: tabCountStatic(project.services.length),
                  icon: <Layers3 className="size-4" />,
                },
              ]),
          ...(designOnly || !canViewPayments
            ? []
            : [
                {
                  id: 'payments',
                  label: 'Payments',
                  count: tabCountFromPagedList(payments),
                  icon: <Wallet className="size-4" />,
                },
              ]),
          ...(designOnly
            ? []
            : [
                {
                  id: 'punch',
                  label: 'Punch list',
                  count: tabCountStatic(project.punchList?.length ?? 0),
                  icon: <ClipboardList className="size-4" />,
                },
              ]),
          ...(canDrawings
            ? [
                {
                  id: 'design',
                  label: 'Design',
                  count: designTab.tabCount,
                  icon: <Eye className="size-4" />,
                },
              ]
            : []),
          {
            id: 'documents',
            label: 'Documents',
            count: tabCountFromPagedList(projectDocuments),
            icon: <ScrollText className="size-4" />,
          },
        ]}
        value={tab}
        onChange={onTabChange}
      />

      {tab === 'quote' && canSeeQuotes ? (
        <SectionCard
          icon={<FileText />}
          title={linkedQuote?.quoteNumber ?? (typeof project.quoteId === 'string' ? 'Quote' : project.quoteId.quoteNumber)}
          description={linkedQuote?.title ?? (typeof project.quoteId === 'string' ? '' : project.quoteId.title)}
          actions={
            projectQuoteId ? (
              <Button type="button" size="sm" variant="outline" onClick={() => navigate(`/app/quotes/${projectQuoteId}`)}>
                Open quote
              </Button>
            ) : null
          }
          bodyClassName="space-y-4"
        >
          {linkedQuote ? (
            <div className="space-y-2">
              {linkedQuote.lines.map((line) => (
                <div key={line._id ?? line.name} className="flex items-center justify-between gap-3 text-sm">
                  <span>{line.name}</span>
                  <span className="font-semibold">{money(line.lineSell)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-line pt-2 text-base dark:border-white/10">
                <span className="font-bold">Total</span>
                <span className="font-extrabold">{money(linkedQuote.grandTotal)}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted">Loading the quote…</p>
          )}
        </SectionCard>
      ) : null}

      {tab === 'contract' && canSeeContracts ? (
        <SectionCard
          icon={<FileSignature />}
          title={typeof project.contractId === 'string' ? 'Contract' : project.contractId.contractNumber}
          description={typeof project.contractId === 'string' ? undefined : project.contractId.title}
          actions={
            contractId ? (
              <Button type="button" size="sm" variant="outline" onClick={() => navigate(`/app/contracts/${contractId}`)}>
                Open contract
              </Button>
            ) : null
          }
          bodyClassName="space-y-3"
        >
          {typeof project.contractId === 'string' ? null : (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Status</dt>
                <dd className="font-semibold">{project.contractId.status}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Current value</dt>
                <dd className="font-semibold">{money(project.contractId.currentValue)}</dd>
              </div>
            </dl>
          )}
          <p className="text-sm text-muted">Contract paperwork is under Documents; design uses the Design tab.</p>
        </SectionCard>
      ) : null}

      {tab === 'documents' && projectClientId ? (
        <ClientDocumentsTab
          clientId={projectClientId}
          canUpdate={canEditDocuments}
          documents={projectDocuments}
          projectId={projectId}
          emptyMessage="Files added on the contract appear here after the project starts."
        />
      ) : null}

      {tab === 'payments' ? (
        canViewPayments ? (
          <ProjectPaymentsTab
            projectId={projectId}
            canRecord={canRecordPayments}
            payments={payments}
            side={paymentSide}
            onSideChange={changePaymentSide}
            query={paymentQuery}
            onQueryChange={setPaymentQuery}
          />
        ) : (
          <Panel>
            <p className="text-sm text-muted">
              Payment records are available to roles that can view payments.
            </p>
          </Panel>
        )
      ) : null}

      {tab === 'overview' ? (
      <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <SectionCard icon={<FolderKanban />} title="Project details">
          <form className="space-y-4" onSubmit={saveProject}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Title" htmlFor="project-title" requiredMark>
                <Input
                  leadingIcon={<FileText className="size-4" />}
                  id="project-title"
                  required
                  value={title}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </Field>
              <Field label="Work" htmlFor="project-work">
                <Input
                  leadingIcon={<HardHat className="size-4" />}
                  id="project-work"
                  value={formatWorkLabel(project.workType, project.projectTypes)}
                  disabled
                  readOnly
                />
              </Field>
              <Field label="Status" htmlFor="project-status">
                <Select
                  leadingIcon={<Tag className="size-4" />}
                  id="project-status"
                  value={status === 'done' ? 'done' : status}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setStatus(event.target.value as ProjectStatus)}
                >
                  {PROJECT_STATUS_OPTIONS.filter((option) => option.value !== 'done').map(
                    (option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ),
                  )}
                  {project.status === 'done' ? <option value="done">Done</option> : null}
                </Select>
              </Field>
              {canViewCosts ? (
              <Field label="Expected cost (from quote)" htmlFor="project-budget">
                <Input
                  id="project-budget"
                  leadingIcon={<DollarSign className="size-4" />}
                  value={money(costSummary.expected)}
                  disabled
                />
              </Field>
              ) : null}
              {canViewCosts ? (
                <Field label="Actual cost recorded" htmlFor="project-actual-cost">
                  <Input
                    id="project-actual-cost"
                    leadingIcon={<DollarSign className="size-4" />}
                    value={
                      costSummary.recordedCount > 0
                        ? `${money(costSummary.actual)} (${costSummary.recordedCount}/${costSummary.serviceCount})`
                        : 'Not recorded yet'
                    }
                    disabled
                  />
                </Field>
              ) : null}
              <Field label="Start date" htmlFor="project-start">
                <Input
                  leadingIcon={<Calendar className="size-4" />}
                  id="project-start"
                  type="date"
                  value={startDate}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              </Field>
              <Field label="Target completion" htmlFor="project-target">
                <Input
                  leadingIcon={<Calendar className="size-4" />}
                  id="project-target"
                  type="date"
                  value={targetCompletionDate}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setTargetCompletionDate(event.target.value)}
                />
              </Field>
              {canAssign && canPickPeople ? (
              <Field
                label="Project manager"
                htmlFor="project-manager"
                hint={
                  peopleReady &&
                  projectManagerOptions.length === 0
                    ? 'Invite a teammate with the Project Manager role.'
                    : undefined
                }
              >
                <Select
                  leadingIcon={<Users className="size-4" />}
                  id="project-manager"
                  value={managerId}
                  disabled={!canManage || project.status === 'done' || projectManagerOptions.length === 0}
                  onChange={(event) => setManagerId(event.target.value)}
                >
                  <option value="">Select project manager</option>
                  {projectManagerOptions.map((member) => (
                    <option key={member.userId._id} value={member.userId._id}>
                      {memberLabel(member)}
                    </option>
                  ))}
                </Select>
              </Field>
              ) : null}
              {canAssign ? (
                <Field
                  label="Designers"
                  htmlFor="project-designers"
                  hint={
                    peopleReady &&
                    people.every((member) => !member.roleIds.some((role) => role.systemKey === 'designer'))
                      ? 'Invite a teammate with the Designer role. Only that role can be assigned here.'
                      : undefined
                  }
                >
                  <MultiSelect
                    id="project-designers"
                    value={designerIds}
                    disabled={project.status === 'done' || (!canManage && saving)}
                    placeholder={
                      peopleReady &&
                      people.every((member) => !member.roleIds.some((role) => role.systemKey === 'designer'))
                        ? 'No Designer accounts yet'
                        : 'Select designers'
                    }
                    options={people
                      .filter((member) => member.roleIds.some((role) => role.systemKey === 'designer'))
                      .map((member) => ({ value: member.userId._id, label: memberLabel(member) }))}
                    onChange={setDesignerIds}
                  />
                </Field>
              ) : null}
            </div>
            {canAssign && !canManage && project.status !== 'done' ? (
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setSaving(true)
                  setError('')
                  void projectsService
                    .update(projectId, { designerUserIds: designerIds })
                    .then((saved) => {
                      setProject(saved)
                      setDesignerIds((saved.designerUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean))
                    })
                    .catch((err) => setError(getErrorMessage(err)))
                    .finally(() => setSaving(false))
                }}
              >
                Save designers
              </Button>
            ) : null}
            <ProjectJournalNotesEditor
              value={journalNotes}
              onChange={setJournalNotes}
              disabled={!canManage || project.status === 'done'}
            />
            {canManage && project.status !== 'done' ? (
              <Button
                type="submit"
                disabled={saving || !projectDirty}
                icon={<Check className="size-4" />}
              >
                {saving ? 'Saving…' : 'Save project'}
              </Button>
            ) : null}
          </form>
        </SectionCard>

        <SectionCard
          icon={<ClipboardList />}
          title="Summary"
          className="h-auto"
          bodyClassName="space-y-3"
          actions={
            <Badge variant={scheduleBadgeVariant(project.scheduleStatus)}>
              <CheckCircle2 className="size-3.5" />
              {scheduleStatusLabel(project.scheduleStatus)}
            </Badge>
          }
        >
          <ProjectSummary
            designOnly={designOnly}
            canViewCosts={canViewCosts}
            canViewPayments={canViewPayments}
            canSeeContracts={canSeeContracts}
            clientName={projectClientName(project)}
            contract={typeof project.contractId === 'object' ? project.contractId : null}
            manager={projectUserName(project.projectManagerUserId)}
            designers={peopleLabel(project.designerUserIds)}
            progress={progress}
            progressEmpty={project.services.length === 0}
            quoteSubtotal={typeof project.quoteId === 'object' ? project.quoteId.subtotal : undefined}
            quoteDiscount={typeof project.quoteId === 'object' ? project.quoteId.totalDiscount : undefined}
            quoteMargin={typeof project.quoteId === 'object' ? project.quoteId.totalMargin : undefined}
            quoteCost={typeof project.quoteId === 'object' ? project.quoteId.totalCost : undefined}
            costSummary={canViewCosts ? costSummary : null}
            payments={payments.result.summary}
            paymentsLoading={payments.initialLoading}
            recurring={Boolean(project.recurringBilling?.enabled)}
            recurringBilling={project.recurringBilling}
            closeout={
              project.status === 'done'
                ? ''
                : closeBlockedReason || 'Close-out requires every service stage done and an empty punch list.'
            }
            onOpenPayments={(next) => {
              changePaymentSide(next)
              onTabChange('payments')
            }}
          />
        </SectionCard>

        {!designOnly && project.recurringBilling?.enabled ? (
          <ProjectRecurringBillingCard
            projectId={projectId}
            projectStatus={project.status}
            recurringBilling={project.recurringBilling}
            canManage={canManage}
            onSaved={(saved) => setProject(saved)}
          />
        ) : null}
        {!designOnly && !project.recurringBilling?.enabled ? (
          <ProjectWarrantyCard
            projectId={projectId}
            projectStatus={project.status}
            warranty={project.warranty}
            canManage={canManage}
            onSaved={(saved) => setProject(saved)}
          />
        ) : null}
      </div>
      ) : null}

      {tab === 'design' && canDrawings ? (
        <DrawingsPage
          fixedProjectId={projectId}
          onListChange={() => designTab.list.reload()}
        />
      ) : null}

      {tab === 'stages' ? (
      <Stack className="gap-3">
        {sortedServices.length === 0 || stageView !== 'kanban' ? (
          <div className="flex justify-end">{stageViewSwitch}</div>
        ) : null}
        {sortedServices.length === 0 ? (
          <Panel>
            <EmptyState compact>
              {project.recurringBilling?.enabled
                ? 'Recurring maintenance projects do not use service stages.'
                : 'This project has no services yet.'}
            </EmptyState>
          </Panel>
        ) : stageView === 'kanban' ? (
          <ProjectStageBoard
            services={sortedServices}
            punchList={project.punchList ?? []}
            canDrag={stageEditable}
            canPunch={(canStages || canManage) && project.status !== 'done'}
            saving={saving}
            movingStageKey={advancingStageKey}
            viewToggle={stageViewSwitch}
            onMoveStage={(serviceId, stage, nextStatus) => {
              if (nextStatus === 'done') openCompleteStage(serviceId, stage)
              else void advanceStageStatus(serviceId, stage, nextStatus)
            }}
            onOpenStage={openStage}
            onPunchStatus={(itemId, nextStatus) => void markPunchStatus(itemId, nextStatus)}
          />
        ) : (
          sortedServices.map((service) => {
            const rows = [...service.stages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            const complete = serviceIsComplete(service)
            const hasActual = serviceHasActualCost(service)
            const expected = Math.max(0, service.cost || 0)
            const actual = hasActual ? Number(service.actualCost) || 0 : null
            const variance = actual === null ? null : costVarianceLabel(expected, actual)
            const canEnterActual =
              canManageCosts &&
              complete &&
              project.status !== 'done' &&
              !project.recurringBilling?.enabled
            return (
              <Panel key={service._id} className="overflow-hidden p-0">
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition hover:bg-cream-100 dark:hover:bg-white/5"
                  aria-expanded={serviceIsOpen(service._id)}
                  onClick={() => toggleService(service._id)}
                >
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 text-muted transition',
                      serviceIsOpen(service._id) && 'rotate-180',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base font-bold text-ink">{service.name}</h3>
                    {canViewCosts ? (
                      <p className="mt-0.5 truncate text-xs text-muted">
                        Expected {money(expected)}
                        {actual !== null ? ` · Actual ${money(actual)}` : complete ? ' · Actual pending' : ''}
                      </p>
                    ) : null}
                  </div>
                  {canViewCosts && variance ? (
                    <Badge variant={variance.tone} className="hidden sm:inline-flex">
                      {variance.text}
                    </Badge>
                  ) : null}
                  <ProgressDonut value={service.progressPercent} empty={rows.length === 0} size={46} stroke={5} />
                </button>
                {serviceIsOpen(service._id) ? (
                  <div className="border-t border-line px-4 pt-3 pb-4 dark:border-white/10">
                    {canViewCosts && !project.recurringBilling?.enabled ? (
                      <div className="mb-4 rounded-xl border border-line bg-cream-100 px-3 py-3 dark:border-white/10 dark:bg-white/5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-ink">Service cost</p>
                          {variance ? <Badge variant={variance.tone}>{variance.text}</Badge> : null}
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <Field label="Expected" htmlFor={`expected-cost-${service._id}`}>
                            <Input
                              id={`expected-cost-${service._id}`}
                              leadingIcon={<DollarSign className="size-4" />}
                              value={money(expected)}
                              disabled
                            />
                          </Field>
                          <Field label="Actual" htmlFor={`actual-cost-${service._id}`}>
                            {canEnterActual ? (
                              <Input
                                id={`actual-cost-${service._id}`}
                                leadingIcon={<DollarSign className="size-4" />}
                                type="number"
                                min={0}
                                step="0.01"
                                inputMode="decimal"
                                placeholder="Enter actual cost"
                                value={actualCostDraftValue(service)}
                                disabled={savingCostId === service._id}
                                onChange={(event) =>
                                  setActualCostDrafts((current) => ({
                                    ...current,
                                    [service._id]: event.target.value,
                                  }))
                                }
                              />
                            ) : (
                              <Input
                                id={`actual-cost-${service._id}`}
                                leadingIcon={<DollarSign className="size-4" />}
                                value={hasActual ? money(actual ?? 0) : complete ? 'Pending' : 'Finish stages first'}
                                disabled
                              />
                            )}
                          </Field>
                          <div className="flex items-end">
                            {canEnterActual ? (
                              <Button
                                type="button"
                                variant={hasActual ? 'outline' : 'secondary'}
                                disabled={savingCostId === service._id}
                                onClick={() => void saveServiceActualCost(service)}
                              >
                                <Check className="size-4" />
                                {savingCostId === service._id
                                  ? 'Saving…'
                                  : hasActual
                                    ? 'Update actual'
                                    : 'Save actual'}
                              </Button>
                            ) : hasActual && typeof service.actualCostRecordedByUserId !== 'string' ? (
                              <p className="pb-2 text-xs text-muted">
                                Recorded by {projectUserName(service.actualCostRecordedByUserId)}
                                {service.actualCostRecordedAt
                                  ? ` · ${formatDate(service.actualCostRecordedAt)}`
                                  : ''}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    ) : null}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      {rows.length === 0 ? null : rows.reduce((sum, stage) => sum + (stage.weight || 0), 0) === 100 ? (
                        <p className="text-xs text-muted">Weights total 100.</p>
                      ) : (
                        <p className="text-xs font-medium text-danger">
                          Weights on this service must add up to 100 · now{' '}
                          {rows.reduce((sum, stage) => sum + (stage.weight || 0), 0)}.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {stageEditable && !hasActual && rows.length > 1 ? (
                          <p className="max-w-md text-xs text-muted">
                            Drag the handle to reorder execution sequence. Status changes stay on the board view.
                          </p>
                        ) : null}
                        {stageEditable && !hasActual ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            icon={<Plus className="size-3.5" />}
                            onClick={() => openAddStage(service)}
                          >
                            Add stage
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <DataTable
                      columns={stageColumns(service)}
                      data={rows}
                      getRowId={(stage) => stage._id}
                      onRowClick={(stage) => openStage(service._id, stage)}
                      emptyMessage="This service has no stages."
                      reorderable={stageEditable && !hasActual && rows.length > 1}
                      reorderDisabled={saving}
                      onReorderRows={(ordered) => requestStageReorder(service, ordered)}
                    />
                  </div>
                ) : null}
              </Panel>
            )
          })
        )}
      </Stack>
      ) : null}

      {tab === 'punch' ? (
      <Stack className="gap-3">
        <div className="cultivate-bar">
          <h3 className="text-base font-bold">Punch list</h3>
          {canManage && project.status !== 'done' ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setPunchOpen(true)}>
              <Plus className="size-4" />
              Add punch item
            </Button>
          ) : null}
        </div>
        <DataTable
          columns={punchColumns}
          data={[...(project.punchList ?? [])].sort((a, b) =>
            String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
          )}
          getRowId={(item) => item._id}
          emptyMessage="Punch list is clear. Add final fix items before hand-over."
        />
      </Stack>
      ) : null}

      <Drawer
        open={Boolean(selectedStage)}
        onClose={() => !saving && setStageTarget(null)}
        width="lg"
        icon={<Layers3 className="size-5" />}
        title={selectedStage?.name ?? 'Stage'}
        description={
          selectedService
            ? `${selectedStage?.weight ?? 0}% of ${selectedService.name}. It counts when this stage is done.`
            : 'Status, people, photos, and short field videos for this stage.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setStageTarget(null)}>
              Close
            </Button>
            {stageEditable ? (
              <Button type="submit" form="stage-detail-form" disabled={saving} icon={<Check className="size-4" />}>
                {saving ? 'Saving…' : 'Save stage'}
              </Button>
            ) : null}
          </>
        }
      >
        {selectedStage ? (
          <form id="stage-detail-form" className="space-y-4" onSubmit={saveStage}>
            {modalError ? <Alert variant="error">{modalError}</Alert> : null}
            {(() => {
              const structureLocked = Boolean(selectedService && serviceHasActualCost(selectedService))
              return (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Stage name" htmlFor="stage-detail-name" requiredMark>
                <Input
                  leadingIcon={<Layers3 className="size-4" />}
                  id="stage-detail-name"
                  required
                  value={stageDraft.name}
                  disabled={!stageEditable || structureLocked}
                  onChange={(event) =>
                    setStageDraft((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </Field>
              <Field
                label="Weight %"
                htmlFor="stage-detail-weight"
                requiredMark
                hint="Share of this service. Other stages rebalance so the total stays 100."
              >
                <Input
                  leadingIcon={<Hash className="size-4" />}
                  id="stage-detail-weight"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  value={stageDraft.weight}
                  disabled={!stageEditable || structureLocked}
                  onChange={(event) =>
                    setStageDraft((current) => ({ ...current, weight: event.target.value }))
                  }
                />
              </Field>
              <Field label="Status" htmlFor="stage-detail-status">
                <Select
                  leadingIcon={<Tag className="size-4" />}
                  id="stage-detail-status"
                  value={stageDraft.status}
                  disabled={!stageEditable}
                  onChange={(event) =>
                    setStageDraft((current) => ({
                      ...current,
                      status: event.target.value as StageStatus,
                    }))
                  }
                >
                  {STAGE_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Due date" htmlFor="stage-detail-due">
                <Input
                  leadingIcon={<Calendar className="size-4" />}
                  id="stage-detail-due"
                  type="date"
                  value={stageDraft.dueDate}
                  disabled={!stageEditable}
                  onChange={(event) =>
                    setStageDraft((current) => ({ ...current, dueDate: event.target.value }))
                  }
                />
              </Field>
            </div>
              )
            })()}
            {selectedService &&
            stageEditable &&
            !serviceHasActualCost(selectedService) &&
            selectedService.stages.length > 1 ? (
              <Field
                label="Position in sequence"
                htmlFor="stage-detail-sequence"
                hint="Execution order for the phase stepper and delay tracking. Weights stay the same."
              >
                <ProjectStageSequenceSelect
                  id="stage-detail-sequence"
                  stages={selectedService.stages}
                  excludeStageId={selectedStage?._id}
                  value={stageDraft.insertAfter}
                  disabled={!stageEditable}
                  onChange={(insertAfter) =>
                    setStageDraft((current) => ({ ...current, insertAfter }))
                  }
                />
              </Field>
            ) : null}
            <Field label="Notes" htmlFor="stage-detail-notes">
              <Textarea
                leadingIcon={<FileText className="size-4" />}
                id="stage-detail-notes"
                value={stageDraft.notes}
                disabled={!stageEditable}
                onChange={(event) => setStageDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </Field>
            {canPickPeople ? (
              <Field label="Assigned staff" htmlFor="stage-detail-staff">
                {people.length === 0 ? (
                  <p className="text-sm text-muted">No active people to assign.</p>
                ) : (
                  <MultiSelect
                    id="stage-detail-staff"
                    value={stageDraft.assignedUserIds}
                    disabled={!stageEditable}
                    placeholder="Select staff"
                    options={people.map((member) => ({
                      value: member.userId._id,
                      label: memberStaffOptionLabel(member),
                    }))}
                    onChange={(assignedUserIds) =>
                      setStageDraft((current) => ({ ...current, assignedUserIds }))
                    }
                  />
                )}
              </Field>
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-ink">Assigned staff</p>
                <StaffFaces users={selectedStage.assignedUserIds} />
              </div>
            )}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <Camera className="size-4" />
                  Photos &amp; video
                </p>
                {canPhotos && project.status !== 'done' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saving || photoUploading}
                    icon={<Video className="size-4" />}
                    onClick={() => stageTarget && pickPhoto(stageTarget.serviceId, selectedStage._id)}
                  >
                    {photoUploading ? 'Uploading…' : 'Add photo or video'}
                  </Button>
                ) : null}
              </div>
              {(selectedStage.photos ?? []).length === 0 ? (
                <p className="text-sm text-muted">No photos or videos on this stage yet.</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {(selectedStage.photos ?? []).map((photo) => (
                    <div key={photo._id} className="relative">
                      <div
                        role="button"
                        tabIndex={0}
                        className="block w-full cursor-pointer overflow-hidden rounded-xl ring-offset-2 transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-500"
                        aria-label={`View ${photo.name}`}
                        onClick={() =>
                          setExpandedStageMedia({ fileId: photo.fileId, name: photo.name })
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            setExpandedStageMedia({ fileId: photo.fileId, name: photo.name })
                          }
                        }}
                      >
                        <StoredMedia
                          fileId={photo.fileId}
                          alt={photo.name}
                          preview
                          className="aspect-square w-full object-cover"
                        />
                      </div>
                      {canPhotos && project.status !== 'done' ? (
                        <button
                          type="button"
                          aria-label={`Remove ${photo.name}`}
                          className="absolute top-1 right-1 z-10 rounded-full bg-ink/80 p-1 text-white"
                          onClick={() =>
                            stageTarget &&
                            setMediaTarget({
                              serviceId: stageTarget.serviceId,
                              stageId: selectedStage._id,
                              photoId: photo._id,
                              name: photo.name,
                            })
                          }
                        >
                          <X className="size-3" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </form>
        ) : null}
      </Drawer>

      {stageMenu && menuStage
        ? createPortal(
            <>
              <button
                type="button"
                className="fixed inset-0 z-40 cursor-default"
                aria-label="Close stage menu"
                onClick={() => setStageMenu(null)}
              />
              <div
                className="fixed z-50 w-44 overflow-hidden rounded-xl border border-line bg-white/90 p-1 shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-cream-100/95"
                style={{ top: stageMenu.top, left: Math.max(8, stageMenu.left) }}
              >
                <button
                  type="button"
                  className="flex w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-forest-500/10"
                  onClick={() => menuService && openStage(menuService._id, menuStage)}
                >
                  Open stage
                </button>
                {canPhotos && project.status !== 'done' && menuService ? (
                  <button
                    type="button"
                    className="flex w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-forest-500/10"
                    onClick={() => {
                      setStageMenu(null)
                      pickPhoto(menuService._id, menuStage._id)
                    }}
                  >
                    Add photo or video
                  </button>
                ) : null}
                {stageEditable &&
                menuService &&
                !serviceHasActualCost(menuService) &&
                menuService.stages.length > 1 ? (
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-red-500/10"
                    onClick={() => {
                      setStageMenu(null)
                      setDeleteStageTarget({
                        serviceId: menuService._id,
                        stageId: menuStage._id,
                        name: menuStage.name,
                        weight: menuStage.weight,
                        hasMedia: (menuStage.photos?.length ?? 0) > 0,
                        status: menuStage.status,
                      })
                    }}
                  >
                    <Trash2 className="size-3.5" />
                    Remove stage
                  </button>
                ) : null}
              </div>
            </>,
            document.body,
          )
        : null}

      <Drawer
        open={punchOpen}
        onClose={() => setPunchOpen(false)}
        icon={<ClipboardList className="size-5" />}
        title="Add punch item"
        description="Final items to fix before hand-over. Open items block project close-out."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setPunchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-punch-form" disabled={saving} icon={<Check className="size-4" />}>
              Add item
            </Button>
          </>
        }
      >
        <form id="add-punch-form" className="space-y-3" onSubmit={addPunch}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field label="Description" htmlFor="punch-desc" requiredMark>
            <Textarea
              leadingIcon={<ClipboardList className="size-4" />}
              id="punch-desc"
              required
              value={punchForm.description}
              onChange={(event) =>
                setPunchForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Touch up paint on north wall"
            />
          </Field>
          {canPickPeople ? (
            <Field label="Assigned to" htmlFor="punch-assignee">
              <Select
                leadingIcon={<Users className="size-4" />}
                id="punch-assignee"
                value={punchForm.assignedToUserId}
                onChange={(event) =>
                  setPunchForm((current) => ({ ...current, assignedToUserId: event.target.value }))
                }
              >
                <option value="">Unassigned</option>
                {people.map((member) => (
                  <option key={member.userId._id} value={member.userId._id}>
                    {memberLabel(member)}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
        </form>
      </Drawer>

      <Drawer
        open={Boolean(addStageForServiceId)}
        onClose={() => !saving && setAddStageForServiceId(null)}
        width="lg"
        icon={<Plus className="size-5" />}
        title="Add stage"
        description="Same fields as edit. Choose where the stage sits in the sequence; other stage weights rebalance to 100. Photos can be added right after save."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setAddStageForServiceId(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="add-project-stage-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : 'Add stage'}
            </Button>
          </>
        }
      >
        <form id="add-project-stage-form" className="space-y-4" onSubmit={saveNewStage}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Stage name" htmlFor="add-stage-name" requiredMark>
              <Input
                leadingIcon={<Layers3 className="size-4" />}
                id="add-stage-name"
                required
                value={addStageForm.name}
                onChange={(event) =>
                  setAddStageForm((current) => ({ ...current, name: event.target.value }))
                }
                placeholder="Base prep"
              />
            </Field>
            <Field
              label="Weight %"
              htmlFor="add-stage-weight"
              requiredMark
              hint="Other stages shrink automatically so weights still add up to 100."
            >
              <Input
                leadingIcon={<Hash className="size-4" />}
                id="add-stage-weight"
                type="number"
                min={1}
                max={100}
                step={1}
                required
                value={addStageForm.weight}
                onChange={(event) =>
                  setAddStageForm((current) => ({ ...current, weight: event.target.value }))
                }
              />
            </Field>
            <Field label="Status" htmlFor="add-stage-status">
              <Select
                leadingIcon={<Tag className="size-4" />}
                id="add-stage-status"
                value={addStageForm.status}
                onChange={(event) =>
                  setAddStageForm((current) => ({
                    ...current,
                    status: event.target.value as StageStatus,
                  }))
                }
              >
                {STAGE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Due date" htmlFor="add-stage-due">
              <Input
                leadingIcon={<Calendar className="size-4" />}
                id="add-stage-due"
                type="date"
                value={addStageForm.dueDate}
                onChange={(event) =>
                  setAddStageForm((current) => ({ ...current, dueDate: event.target.value }))
                }
              />
            </Field>
          </div>
          {addStageExistingStages.length > 0 ? (
            <Field
              label="Position in sequence"
              htmlFor="add-stage-insert-after"
              hint="Later stages move down one slot. Default is the end of the list."
            >
              <ProjectStageSequenceSelect
                id="add-stage-insert-after"
                stages={addStageExistingStages}
                value={addStageForm.insertAfter}
                onChange={(insertAfter) =>
                  setAddStageForm((current) => ({ ...current, insertAfter }))
                }
              />
            </Field>
          ) : null}
          <Field label="Notes" htmlFor="add-stage-notes">
            <Textarea
              leadingIcon={<FileText className="size-4" />}
              id="add-stage-notes"
              value={addStageForm.notes}
              onChange={(event) =>
                setAddStageForm((current) => ({ ...current, notes: event.target.value }))
              }
            />
          </Field>
          {canPickPeople ? (
            <Field label="Assigned staff" htmlFor="add-stage-staff">
              {people.length === 0 ? (
                <p className="text-sm text-muted">No active people to assign.</p>
              ) : (
                <MultiSelect
                  id="add-stage-staff"
                  value={addStageForm.assignedUserIds}
                  placeholder="Select staff"
                  options={people.map((member) => ({
                    value: member.userId._id,
                    label: memberStaffOptionLabel(member),
                  }))}
                  onChange={(assignedUserIds) =>
                    setAddStageForm((current) => ({ ...current, assignedUserIds }))
                  }
                />
              )}
            </Field>
          ) : null}
          <p className="text-xs text-muted">
            Photos and video can be added on the stage after you save.
          </p>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(stageReorderConfirm)}
        onClose={() => !saving && cancelStageReorder()}
        onConfirm={() => {
          if (!stageReorderConfirm) return
          void commitStageReorder(
            stageReorderConfirm.serviceId,
            stageReorderConfirm.stageIds,
            stageReorderConfirm.previousIds,
          )
        }}
        icon={<ListOrdered className="size-5" />}
        title="Change stage order?"
        description="This move affects stages that already have progress or places upcoming work before completed steps."
        confirmLabel="Reorder stages"
        busyLabel="Saving…"
        busy={saving}
      >
        <p className="text-sm text-muted">
          Due dates stay on each stage until you change them. Kanban status is unchanged.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteStageTarget)}
        onClose={() => setDeleteStageTarget(null)}
        onConfirm={() => void confirmDeleteStage()}
        icon={<Trash2 className="size-5" />}
        title="Remove stage?"
        description={
          deleteStageTarget
            ? `"${deleteStageTarget.name}" (${deleteStageTarget.weight}%) will be removed from this project service.`
            : undefined
        }
        confirmLabel="Remove stage"
        busyLabel="Removing…"
        busy={saving}
      >
        <p className="text-sm text-muted">
          Remaining stage weights are redistributed to total 100. The catalog is not changed.
          {deleteStageTarget?.hasMedia || deleteStageTarget?.status !== 'not_started'
            ? ' This stage has progress or media — removing it cannot be undone.'
            : ''}
        </p>
      </ConfirmDialog>

      <Modal
        open={Boolean(completeTarget)}
        onClose={() => {
          if (advancingStageKey || completeUploading) return
          setCompleteTarget(null)
          setCompleteSelectedIds([])
        }}
        title="Complete stage"
        description={
          completeTarget
            ? `Mark "${completeTarget.stage.name}" done and optionally email selected media to the client.`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={Boolean(advancingStageKey) || completeUploading}
              onClick={() => {
                setCompleteTarget(null)
                setCompleteSelectedIds([])
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!completeTarget || Boolean(advancingStageKey) || completeUploading}
              icon={<Check className="size-4" />}
              onClick={() => {
                if (!completeTarget) return
                void advanceStageStatus(
                  completeTarget.serviceId,
                  completeTarget.stage,
                  'done',
                  completeSelectedIds,
                )
              }}
            >
              {advancingStageKey ? 'Completing…' : 'Mark done'}
            </Button>
          </>
        }
      >
        {completeTarget ? (
          <Stack className="gap-3">
            {modalError ? <Alert variant="error">{modalError}</Alert> : null}
            <p className="text-sm text-muted">
              Photos attach to the stage-finished email (size limits apply). Videos are listed in
              the email only.
            </p>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-ink">Stage media</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={completeUploading}
                icon={<Upload className="size-3.5" />}
                onClick={() => completeFileInput.current?.click()}
              >
                {completeUploading ? 'Uploading…' : 'Upload'}
              </Button>
              <input
                ref={completeFileInput}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(event) => void onCompleteModalUpload(event)}
              />
            </div>
            {(completeTarget.stage.photos ?? []).length === 0 ? (
              <p className="text-sm text-muted">No media yet. Upload optional photos or videos.</p>
            ) : (
              <ul className="space-y-2">
                {(completeTarget.stage.photos ?? []).map((photo) => {
                  const isVideo = /\.(mp4|webm|mov)$/i.test(photo.name)
                  const checked = completeSelectedIds.includes(photo.fileId)
                  return (
                    <li key={photo._id} className="flex items-center gap-3">
                      <input
                        id={`complete-media-${photo._id}`}
                        type="checkbox"
                        className="size-4 accent-forest-700"
                        checked={checked}
                        onChange={(event) => {
                          setCompleteSelectedIds((current) =>
                            event.target.checked
                              ? [...current, photo.fileId]
                              : current.filter((id) => id !== photo.fileId),
                          )
                        }}
                      />
                      <label
                        htmlFor={`complete-media-${photo._id}`}
                        className="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink"
                      >
                        {isVideo ? (
                          <Video className="size-4 shrink-0 text-muted" />
                        ) : (
                          <Camera className="size-4 shrink-0 text-muted" />
                        )}
                        <span className="truncate">{photo.name}</span>
                        {isVideo ? (
                          <Badge variant="muted">Link in email</Badge>
                        ) : (
                          <Badge variant="forest">Attach</Badge>
                        )}
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </Stack>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(expandedStageMedia)}
        onClose={() => setExpandedStageMedia(null)}
        title={expandedStageMedia?.name ?? 'Media'}
        size="xl"
        icon={<Eye className="size-5" />}
      >
        {expandedStageMedia ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <StoredMedia
              fileId={expandedStageMedia.fileId}
              alt={expandedStageMedia.name}
              className="max-h-[min(70vh,720px)] max-w-full rounded-lg object-contain"
            />
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(mediaTarget)}
        onClose={() => setMediaTarget(null)}
        onConfirm={() =>
          mediaTarget &&
          void removePhoto(mediaTarget.serviceId, mediaTarget.stageId, mediaTarget.photoId)
        }
        icon={<X className="size-5" />}
        title="Remove media?"
        description={mediaTarget ? `"${mediaTarget.name}" will be removed from this stage.` : undefined}
        confirmLabel="Remove"
        busyLabel="Removing…"
        busy={saving}
      >
        <p className="text-sm text-muted">You can upload another photo or video to this stage.</p>
      </ConfirmDialog>
    </Stack>
  )
}
