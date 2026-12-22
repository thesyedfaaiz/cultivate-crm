import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  Download,
  Eye,
  FileText,
  History,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  Printer,
  Search,
  Upload,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Field,
  IconButton,
  Input,
  Modal,
  EmptyState,
  PageHeader,
  Pagination,
  Panel,
  SectionCard,
  Select,
  Skeleton,
  Stack,
  Textarea,
  crumb,
  pageCrumbs,
} from '../../components/ui'
import { PdfScrollViewer, type PdfRenderMode } from '../../components/files/PdfScrollViewer'
import { cloneArrayBuffer, isPdfContent } from '../../lib/pdfSniff'
import { StoredImage } from '../../components/files/StoredFile'
import { getErrorMessage } from '../../lib/api'
import { cn } from '../../lib/cn'
import { formatDate, formatDateTime } from '../../lib/formatDate'
import { drawingsService, filesService, projectsService } from '../../services'
import { DEFAULT_PAGE_SIZE, rangeLabel } from '../../services/pagination'
import { useAuthStore } from '../../store/authStore'
import {
  DRAWING_TYPE_OPTIONS,
  drawingPersonName,
  drawingStatusLabel,
  drawingTypeLabel,
  type DrawingDetail,
  type DrawingSummary,
  type DrawingVersionStatus,
  type DrawingType,
  type DrawingVersion,
} from '../../types/drawing'
import type { ProjectRecord } from '../../types/project'
import { projectClientName } from '../../types/project'

function statusVariant(status: DrawingVersionStatus) {
  if (status === 'approved') return 'success' as const
  if (status === 'revision_requested') return 'warning' as const
  if (status === 'replaced') return 'muted' as const
  return 'gold' as const
}

function statusDot(status: DrawingVersionStatus) {
  if (status === 'approved') return 'bg-emerald-500'
  if (status === 'revision_requested') return 'bg-amber-500'
  if (status === 'replaced') return 'bg-cream-400 dark:bg-white/40'
  return 'bg-orange-400'
}

function VersionChip({ number }: { number: number }) {
  return (
    <span className="inline-flex rounded-md bg-cream-200 px-1.5 py-0.5 text-[10px] leading-none font-bold text-ink dark:bg-white/10">
      v{number}
    </span>
  )
}

function StatusPill({ status }: { status: DrawingVersionStatus }) {
  return (
    <Badge variant={statusVariant(status)} className="gap-1 px-1.5 py-0 text-[10px] leading-4">
      <span className={cn('size-1.5 rounded-full', statusDot(status))} />
      {drawingStatusLabel(status)}
    </Badge>
  )
}

function projectLabel(project: ProjectRecord) {
  const client = projectClientName(project)
  return client ? `${project.projectNumber} · ${project.title} · ${client}` : `${project.projectNumber} · ${project.title}`
}

function defaultDrawingName(type: DrawingType) {
  return `${drawingTypeLabel(type)} plan`
}

function FileDrop({
  file,
  onFile,
}: {
  file: File | null
  onFile: (file: File | null) => void
}) {
  return (
    <label
      className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#c5e0c0] bg-[#f4faf3] px-4 py-8 text-center dark:border-forest-400/35 dark:bg-white/[0.04]"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const next = event.dataTransfer.files?.[0]
        if (next) onFile(next)
      }}
    >
      <Upload className="size-6 text-forest-700 dark:text-forest-300" />
      <span className="text-sm font-semibold">{file ? file.name : 'Drop PDF or image here'}</span>
      <span className="text-xs text-muted">PNG, JPEG, WebP, or PDF</span>
      <input
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
      />
    </label>
  )
}

function DrawingListSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading drawings">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex gap-2 rounded-xl border border-line p-2 dark:border-white/10"
          aria-hidden
        >
          <Skeleton className="size-12 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-2 py-0.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ViewerSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3" aria-busy="true" aria-label="Loading drawing">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-56" />
        </div>
        <Skeleton className="h-6 w-28 rounded-full" />
      </div>
      <Skeleton className="h-7 w-48 rounded-full" />
      <Skeleton className="min-h-0 flex-1 rounded-xl" />
    </div>
  )
}

function SideSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="mt-1 size-3.5 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      ))}
    </div>
  )
}

function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-cream-200 hover:text-ink max-md:size-10 dark:hover:bg-white/10"
    >
      {children}
    </button>
  )
}

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2]

function ViewerBar({
  zoom,
  fullscreen,
  pdfRenderMode,
  onZoomOut,
  onZoomIn,
  onZoom,
  onDownload,
  onPrint,
  onFullscreen,
}: {
  zoom: number | 'fit'
  fullscreen: boolean
  pdfRenderMode: PdfRenderMode | null
  onZoomOut: () => void
  onZoomIn: () => void
  onZoom: (zoom: number | 'fit') => void
  onDownload: () => void
  onPrint: () => void
  onFullscreen: () => void
}) {
  const zoomLabel = zoom === 'fit' ? 'Fit' : `${Math.round(zoom * 100)}%`
  const embeddedViewer = pdfRenderMode === 'iframe'
  return (
    <div className="flex max-w-full min-w-0 shrink-0 flex-wrap items-center gap-0.5 self-start rounded-lg border border-line bg-cream-100 px-1 py-0.5 text-ink dark:border-white/15 dark:bg-white/10">
      <ToolbarButton label="Download" onClick={onDownload}>
        <Download className="size-3.5" />
      </ToolbarButton>
      {!embeddedViewer ? (
        <ToolbarButton label="Print" onClick={onPrint}>
          <Printer className="size-3.5" />
        </ToolbarButton>
      ) : null}
      {embeddedViewer ? (
        <span className="max-w-[14rem] px-1.5 text-xs leading-tight text-muted">
          Zoom with the viewer below
        </span>
      ) : (
        <>
      <span className="mx-1 h-4 w-px bg-line dark:bg-white/15" />
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={onZoomOut}
        className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-line text-muted hover:bg-cream-200 hover:text-ink max-md:size-10 dark:border-white/15 dark:hover:bg-white/10"
      >
        <Minus className="size-3.5 max-md:size-4" />
      </button>
      <span
        className="min-w-12 px-1.5 text-center text-[13px] font-medium text-ink tabular-nums"
        aria-live="polite"
      >
        {zoomLabel}
      </span>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={onZoomIn}
        className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border border-line text-muted hover:bg-cream-200 hover:text-ink max-md:size-10 dark:border-white/15 dark:hover:bg-white/10"
      >
        <Plus className="size-3.5 max-md:size-4" />
      </button>
      <label className="relative ml-1 inline-flex items-center">
        <span className="sr-only">Zoom</span>
        <select
          aria-label="Zoom"
          value={zoom === 'fit' ? 'fit' : String(zoom)}
          onChange={(event) => {
            const value = event.target.value
            onZoom(value === 'fit' ? 'fit' : Number(value))
          }}
          className="h-7 cursor-pointer appearance-none rounded-md bg-transparent pr-5 pl-1.5 text-[13px] font-medium text-ink max-md:h-10"
        >
          <option value="fit">Fit</option>
          {ZOOM_PRESETS.map((preset) => (
            <option key={preset} value={String(preset)}>
              {Math.round(preset * 100)}%
            </option>
          ))}
          {zoom !== 'fit' && !ZOOM_PRESETS.includes(zoom) ? (
            <option value={String(zoom)}>{zoomLabel}</option>
          ) : null}
        </select>
        <ChevronDown className="pointer-events-none absolute right-0.5 size-3 text-muted" />
      </label>
      <ToolbarButton label="Fit" onClick={() => onZoom('fit')}>
        <Search className="size-3.5" />
      </ToolbarButton>
        </>
      )}
      <span className="mx-1 h-4 w-px bg-line dark:bg-white/15" />
      <ToolbarButton label={fullscreen ? 'Exit full screen' : 'Full screen'} onClick={onFullscreen}>
        {fullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
      </ToolbarButton>
    </div>
  )
}

function DrawingFrame({
  fileId,
  contentType,
  name,
  zoom,
  onPdfRenderModeChange,
}: {
  fileId: string
  contentType: string
  name: string
  zoom: number | 'fit'
  onPdfRenderModeChange?: (mode: PdfRenderMode) => void
}) {
  const [pdfRenderMode, setPdfRenderMode] = useState<PdfRenderMode>('canvas')
  const [src, setSrc] = useState('')
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null)
  const [mediaKind, setMediaKind] = useState<'pdf' | 'image' | null>(null)
  const [resolvedType, setResolvedType] = useState(contentType)
  const [failed, setFailed] = useState(false)
  const [naturalWidth, setNaturalWidth] = useState(0)
  const onPdfModeRef = useRef(onPdfRenderModeChange)

  useEffect(() => {
    onPdfModeRef.current = onPdfRenderModeChange
  }, [onPdfRenderModeChange])

  const handlePdfRenderModeChange = useCallback((mode: PdfRenderMode) => {
    setPdfRenderMode(mode)
    onPdfModeRef.current?.(mode)
  }, [])

  useEffect(() => {
    let objectUrl = ''
    let cancelled = false
    setSrc('')
    setPdfData(null)
    setMediaKind(null)
    setResolvedType(contentType)
    setFailed(false)
    setNaturalWidth(0)
    setPdfRenderMode('canvas')
    onPdfModeRef.current?.('canvas')
    void filesService
      .open(fileId)
      .then(async (blob) => {
        if (cancelled) return
        const buffer = await blob.arrayBuffer()
        const fileCopy = cloneArrayBuffer(buffer)
        const type =
          blob.type && blob.type !== 'application/octet-stream'
            ? blob.type
            : isPdfContent(fileCopy, contentType, name)
              ? 'application/pdf'
              : contentType
        setResolvedType(type)
        if (isPdfContent(fileCopy, type, name)) {
          setPdfData(fileCopy)
          setMediaKind('pdf')
          return
        }
        setMediaKind('image')
        objectUrl = URL.createObjectURL(new Blob([fileCopy], { type }))
        setSrc(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileId, contentType, name])

  const shell =
    'min-h-0 flex-1 rounded-xl border border-line bg-cream-100 dark:border-white/10 dark:bg-black/20'
  const pdfShell =
    pdfRenderMode === 'iframe'
      ? cn(shell, 'flex min-h-0 flex-col overflow-hidden')
      : cn(shell, 'overflow-auto px-2 py-2')
  if (failed) {
    return (
      <div className={cn(shell, 'flex items-center justify-center')}>
        <p className="text-sm text-muted">This file could not be opened.</p>
      </div>
    )
  }
  const isPdf =
    mediaKind === 'pdf' ||
    (mediaKind === null &&
      (resolvedType === 'application/pdf' ||
        contentType === 'application/pdf' ||
        name.toLowerCase().endsWith('.pdf')))
  if (isPdf) {
    if (!pdfData) return <div className={cn(shell, 'animate-pulse bg-cream-200 dark:bg-white/10')} />
    return (
      <PdfScrollViewer
        data={pdfData}
        zoom={zoom}
        name={name}
        className={pdfShell}
        onRenderModeChange={handlePdfRenderModeChange}
      />
    )
  }
  if (!src) return <div className={cn(shell, 'animate-pulse bg-cream-200 dark:bg-white/10')} />
  return (
    <div className={shell}>
      <img
        src={src}
        alt={name}
        onLoad={(event) => setNaturalWidth(event.currentTarget.naturalWidth)}
        className={cn(
          'mx-auto block',
          zoom === 'fit' ? 'h-full max-h-full w-full object-contain' : 'max-w-none',
        )}
        style={
          zoom === 'fit' || !naturalWidth
            ? undefined
            : { width: Math.round(naturalWidth * zoom) }
        }
      />
    </div>
  )
}

export function DrawingsPage({
  fixedProjectId,
  fixedContractId,
  onListChange,
}: {
  fixedProjectId?: string
  fixedContractId?: string
  onListChange?: () => void
}) {
  const embedded = Boolean(fixedProjectId || fixedContractId)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canUpload = hasPermission('drawings.upload')
  const canApprove = hasPermission('drawings.approve')
  const canComment = canUpload || canApprove
  const designerChips = canUpload && !canApprove
  const [searchParams] = useSearchParams()
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [projectId, setProjectId] = useState(fixedProjectId || searchParams.get('projectId') || '')
  const [type, setType] = useState('')
  const [status, setStatus] = useState(searchParams.get('status') || '')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<DrawingSummary[]>([])
  const [total, setTotal] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [selectedId, setSelectedId] = useState(searchParams.get('drawingId') || '')
  const [detail, setDetail] = useState<DrawingDetail | null>(null)
  const [detailError, setDetailError] = useState('')
  const [versionNumber, setVersionNumber] = useState(0)
  const [zoom, setZoom] = useState<number | 'fit'>('fit')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [versionOpen, setVersionOpen] = useState(false)
  const [revisionOpen, setRevisionOpen] = useState(false)
  const [commentOpen, setCommentOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [createForm, setCreateForm] = useState({
    projectId: fixedProjectId || '',
    type: 'site' as DrawingType,
    name: defaultDrawingName('site'),
    dueDate: '',
    note: '',
    file: null as File | null,
  })
  const [versionFile, setVersionFile] = useState<File | null>(null)
  const [versionNote, setVersionNote] = useState('')
  const [remark, setRemark] = useState('')
  const [editName, setEditName] = useState('')
  const [editType, setEditType] = useState<DrawingType>('site')
  const [editDue, setEditDue] = useState('')
  const openedVersion = useRef(false)
  const loadedId = useRef('')
  const viewerRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [pdfRenderMode, setPdfRenderMode] = useState<PdfRenderMode | null>(null)
  const [hiddenRemarkKey, setHiddenRemarkKey] = useState('')

  useEffect(() => {
    function onChange() {
      setFullscreen(document.fullscreenElement === viewerRef.current)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    if (fixedProjectId) {
      setProjectId(fixedProjectId)
      return
    }
    if (fixedContractId) return
    let cancelled = false
    void projectsService
      .list({ page: 1, pageSize: 100 })
      .then((result) => {
        if (!cancelled) setProjects(result.items)
      })
      .catch(() => {
        if (!cancelled) setProjects([])
      })
    return () => {
      cancelled = true
    }
  }, [fixedProjectId, fixedContractId])

  useEffect(() => {
    let cancelled = false
    setListLoading(true)
    void drawingsService
      .list({
        page,
        pageSize: DEFAULT_PAGE_SIZE,
        projectId: fixedContractId ? undefined : projectId || undefined,
        contractId: fixedContractId || undefined,
        type: type || undefined,
        status: status || undefined,
      })
      .then((result) => {
        if (cancelled) return
        setItems(result.items)
        setTotal(result.total)
        setPageCount(result.pageCount)
        setCounts(result.counts ?? {})
        setListError('')
        onListChange?.()
        setSelectedId((current) => {
          if (current && result.items.some((item) => item._id === current)) return current
          if (current && searchParams.get('drawingId') === current) return current
          return result.items[0]?._id ?? ''
        })
      })
      .catch((error) => {
        if (cancelled) return
        setListError(getErrorMessage(error))
        setItems([])
        setTotal(0)
        setPageCount(1)
      })
      .finally(() => {
        if (!cancelled) setListLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, projectId, type, status, fixedContractId])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      setDetailError('')
      loadedId.current = ''
      return
    }
    let cancelled = false
    setDetail(null)
    setDetailError('')
    void drawingsService
      .get(selectedId)
      .then((next) => {
        if (cancelled) return
        setDetail(next)
        setDetailError('')
        if (loadedId.current !== next._id) {
          loadedId.current = next._id
          setVersionNumber(next.currentVersionNumber)
          setZoom('fit')
          setComment('')
        }
        setEditName(next.name)
        setEditType(next.type)
        setEditDue(next.dueDate ?? '')
      })
      .catch((error) => {
        if (!cancelled) setDetailError(getErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [selectedId])

  useEffect(() => {
    if (openedVersion.current || !detail) return
    if (searchParams.get('version') !== '1' || searchParams.get('drawingId') !== detail._id) return
    if (!canUpload) return
    openedVersion.current = true
    setVersionOpen(true)
  }, [detail, searchParams, canUpload])

  const version = useMemo(() => {
    if (!detail) return undefined
    return (
      detail.versions.find((item) => item.number === versionNumber) ??
      detail.versions[0]
    )
  }, [detail, versionNumber])

  const viewingLatest = Boolean(detail && version && version.number === detail.currentVersionNumber)
  const comments = (detail?.comments ?? [])
    .filter((item) => item.versionNumber === version?.number)
    .slice()
    .reverse()

  function reloadList() {
    setPage(1)
    setListLoading(true)
    void drawingsService
      .list({
        page: 1,
        pageSize: DEFAULT_PAGE_SIZE,
        projectId: fixedContractId ? undefined : projectId || undefined,
        contractId: fixedContractId || undefined,
        type: type || undefined,
        status: status || undefined,
      })
      .then((result) => {
        setItems(result.items)
        setTotal(result.total)
        setPageCount(result.pageCount)
        setCounts(result.counts ?? {})
        setListError('')
        onListChange?.()
      })
      .catch((error) => setListError(getErrorMessage(error)))
      .finally(() => setListLoading(false))
  }

  function applyDetail(next: DrawingDetail) {
    setDetail(next)
    setSelectedId(next._id)
    loadedId.current = next._id
    setVersionNumber(next.currentVersionNumber)
    setEditName(next.name)
    setEditType(next.type)
    setEditDue(next.dueDate ?? '')
    reloadList()
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault()
    if (!createForm.file) {
      setFormError('Choose a PDF or image.')
      return
    }
    setBusy(true)
    setFormError('')
    try {
      const next = await drawingsService.create(createForm.file, {
        ...(fixedContractId
          ? { contractId: fixedContractId }
          : { projectId: fixedProjectId || createForm.projectId }),
        type: createForm.type,
        name: createForm.name.trim(),
        dueDate: fixedContractId ? undefined : createForm.dueDate || undefined,
        note: createForm.note.trim() || undefined,
      })
      setCreateOpen(false)
      applyDetail(next)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function submitVersion(event: FormEvent) {
    event.preventDefault()
    if (!detail || !versionFile) {
      setFormError('Choose a PDF or image.')
      return
    }
    if (!versionNote.trim()) {
      setFormError('Say what changed.')
      return
    }
    setBusy(true)
    setFormError('')
    try {
      const next = await drawingsService.addVersion(detail._id, versionFile, versionNote.trim())
      setVersionOpen(false)
      setVersionFile(null)
      setVersionNote('')
      applyDetail(next)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function submitRevision(event: FormEvent) {
    event.preventDefault()
    if (!detail || !remark.trim()) {
      setFormError('A remark is required.')
      return
    }
    setBusy(true)
    setFormError('')
    try {
      const next = await drawingsService.requestRevision(detail._id, remark.trim())
      setRevisionOpen(false)
      setRemark('')
      applyDetail(next)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function approve() {
    if (!detail) return
    setBusy(true)
    setDetailError('')
    try {
      applyDetail(await drawingsService.approve(detail._id))
    } catch (error) {
      setDetailError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function saveDetails() {
    if (!detail) return
    setBusy(true)
    setFormError('')
    try {
      applyDetail(
        await drawingsService.update(detail._id, {
          name: editName.trim(),
          type: editType,
          dueDate: editDue || null,
        }),
      )
      setDetailsOpen(false)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function sendComment(event: FormEvent) {
    event.preventDefault()
    if (!detail || !version || !comment.trim()) return
    setBusy(true)
    setFormError('')
    try {
      const next = await drawingsService.comment(detail._id, version.number, comment.trim())
      setComment('')
      setCommentOpen(false)
      setDetail(next)
      reloadList()
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function download(file: DrawingVersion) {
    const blob = await filesService.open(file.fileId)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.fileName || 'drawing'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }

  async function printFile(file: DrawingVersion) {
    const blob = await filesService.open(file.fileId)
    const url = URL.createObjectURL(blob)
    const popup = window.open(url, '_blank', 'noopener')
    if (!popup) {
      setDetailError('Allow pop-ups to print this drawing.')
      return
    }
    popup.addEventListener('load', () => popup.print())
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  function openDetails() {
    if (!detail) return
    setEditName(detail.name)
    setEditType(detail.type)
    setEditDue(detail.dueDate ?? '')
    setFormError('')
    setDetailsOpen(true)
  }

  function openCreate() {
    setFormError('')
    setCreateForm({
      projectId: fixedProjectId || projectId || projects[0]?._id || '',
      type: 'site',
      name: defaultDrawingName('site'),
      dueDate: '',
      note: '',
      file: null,
    })
    setCreateOpen(true)
  }

  const listFiltered = Boolean(type || status || (!embedded && projectId))
  const awaitingList = listLoading && items.length === 0
  const detailReady = Boolean(detail && selectedId && detail._id === selectedId)
  // A selected drawing stays on the skeleton until its file arrives. The empty
  // panels are only for a finished load with nothing to show.
  const detailPending = Boolean(selectedId) && !detailReady && !detailError
  const nextVersion = (detail?.currentVersionNumber ?? 0) + 1
  const detailsDirty =
    Boolean(detail) &&
    (editName.trim() !== detail?.name ||
      editType !== detail?.type ||
      editDue !== (detail?.dueDate ?? ''))

  const workspace = (
    <div className="grid min-h-0 flex-1 gap-4 max-xl:overflow-y-auto xl:grid-cols-[18rem_minmax(0,1fr)_22rem] xl:overflow-hidden">
      <SectionCard
        density="compact"
        icon={<FileText />}
        title="Design"
        className="h-80 xl:h-full"
        bodyClassName="gap-2 overflow-hidden pt-0"
        actions={
          canUpload && embedded ? (
            <Button type="button" size="sm" icon={<Upload className="size-3.5" />} onClick={openCreate}>
              Upload
            </Button>
          ) : null
        }
      >
        {listError ? <Alert variant="error" className="shrink-0">{listError}</Alert> : null}
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {awaitingList ? <DrawingListSkeleton /> : null}
          {!listLoading && items.length === 0 ? (
            <EmptyState
              className="h-full min-h-0 flex-1 px-4 py-6"
              icon={<FileText className="size-5" />}
              title={listFiltered ? 'No design files match' : 'No design yet'}
            >
              {listFiltered
                ? 'Try another project, type, or status.'
                : canUpload
                  ? 'Upload a design file to start a review.'
                  : 'Design for your projects will show up here.'}
            </EmptyState>
          ) : null}
          <div>
          {items.map((item) => {
            const active = item._id === selectedId
            const image = item.contentType.startsWith('image/')
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => setSelectedId(item._id)}
                className={cn(
                  'flex w-full cursor-pointer items-start gap-2.5 border-l-[3px] px-2 py-2 text-left',
                  active
                    ? 'border-l-forest-500 bg-[#e8f6ea] dark:bg-forest-500/15'
                    : 'border-l-transparent hover:bg-cream-100 dark:hover:bg-white/5',
                )}
              >
                {image && item.fileId ? (
                  <StoredImage fileId={item.fileId} alt="" className="size-11 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-cream-200 text-muted dark:bg-white/10">
                    <FileText className="size-4" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <VersionChip number={item.currentVersionNumber} />
                    <StatusPill status={item.status} />
                  </span>
                  <span className="mt-1 block text-[11px] text-muted">
                    Updated: {formatDate(item.updatedAt)}
                  </span>
                  {item.dueDate ? (
                    <span
                      className={cn(
                        'mt-0.5 block text-[11px]',
                        item.overdue ? 'font-semibold text-danger' : 'text-muted',
                      )}
                    >
                      Due {formatDate(item.dueDate)}
                      {item.overdue ? ' · Overdue' : ''}
                    </span>
                  ) : null}
                </span>
              </button>
            )
          })}
          </div>
        </div>
        {!awaitingList && total > 0 ? (
          <Pagination
            className="shrink-0 px-0 py-1"
            page={page}
            pageCount={Math.max(pageCount, 1)}
            totalLabel={rangeLabel(page, DEFAULT_PAGE_SIZE, total)}
            onChange={(next) => {
              if (next === page) return
              setPage(next)
            }}
          />
        ) : null}
      </SectionCard>

      <Panel className="flex h-[28rem] min-h-0 flex-col gap-2 overflow-hidden p-3 xl:h-full">
        {detailPending || awaitingList ? (
          <ViewerSkeleton />
        ) : !detail || !version ? (
            <EmptyState
              className="h-full min-h-0 flex-1 px-4 py-6"
              icon={<Eye className="size-5" />}
              title={detailError || (items.length > 0 ? 'Select a drawing' : 'Nothing to review')}
            >
              {detailError
                ? undefined
                : items.length > 0
                  ? 'Choose one from the list to open the file.'
                  : 'The file, versions, and comments will show here.'}
            </EmptyState>
        ) : (
          <>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="min-w-0 flex-1 basis-40">
                <div className="flex min-w-0 items-center gap-1">
                  <h2 className="truncate text-base font-bold leading-tight">{detail.name}</h2>
                  {canComment ? (
                    <IconButton
                      className="size-6 max-md:size-10"
                      aria-label="Edit details"
                      title="Edit details"
                      onClick={openDetails}
                    >
                      <Pencil className="size-3" />
                    </IconButton>
                  ) : null}
                </div>
                <p className="truncate text-xs leading-4 text-muted">
                  {detail.projectNumber} · {detail.projectTitle}
                  {detail.clientName ? ` · ${detail.clientName}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Badge variant={statusVariant(viewingLatest ? detail.status : version.status)}>
                  {drawingStatusLabel(viewingLatest ? detail.status : version.status)} · v{version.number}
                </Badge>
                {detail.dueDate ? (
                  <p className={cn('text-xs whitespace-nowrap', detail.overdue ? 'font-semibold text-danger' : 'text-muted')}>
                    Due {formatDate(detail.dueDate)}
                    {detail.overdue ? ' · Overdue' : ''}
                  </p>
                ) : null}
                {canUpload ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={canApprove ? 'outline' : 'primary'}
                    disabled={busy}
                    icon={<Upload className="size-3.5" />}
                    title={
                      viewingLatest
                        ? `Upload version ${nextVersion}`
                        : `Uploads as version ${nextVersion}. The file on screen stays as it is.`
                    }
                    onClick={() => {
                      setFormError('')
                      setVersionFile(null)
                      setVersionNote('')
                      setVersionOpen(true)
                    }}
                  >
                    {viewingLatest ? `Upload v${nextVersion}` : 'Upload new version'}
                  </Button>
                ) : null}
              </div>
            </div>
            {detailError ? <Alert variant="error" className="shrink-0 py-2">{detailError}</Alert> : null}
            {viewingLatest && detail.status === 'revision_requested' && detail.revisionRemark && hiddenRemarkKey !== `${detail._id}:${detail.revisionRemark}` ? (
              <Alert
                variant="warning"
                className="shrink-0 rounded-lg px-3 py-1.5 text-xs"
                onClose={() => setHiddenRemarkKey(`${detail._id}:${detail.revisionRemark}`)}
              >
                {detail.revisionRemark}
              </Alert>
            ) : null}
            <div
              ref={viewerRef}
              className="flex min-h-0 flex-1 flex-col gap-2 bg-cream-50 p-1 dark:bg-[#141c18]"
            >
              <ViewerBar
                zoom={zoom}
                fullscreen={fullscreen}
                pdfRenderMode={pdfRenderMode}
                onZoomOut={() =>
                  setZoom((current) => {
                    const base = current === 'fit' ? 1 : current
                    return Math.max(0.5, Math.round((base - 0.25) * 100) / 100)
                  })
                }
                onZoomIn={() =>
                  setZoom((current) => {
                    const base = current === 'fit' ? 1 : current
                    return Math.min(3, Math.round((base + 0.25) * 100) / 100)
                  })
                }
                onZoom={setZoom}
                onDownload={() => void download(version)}
                onPrint={() => void printFile(version)}
                onFullscreen={() => {
                  const node = viewerRef.current
                  if (!node) return
                  if (document.fullscreenElement === node) void document.exitFullscreen()
                  else void node.requestFullscreen()
                }}
              />
              <DrawingFrame
                fileId={version.fileId}
                contentType={version.contentType}
                name={version.fileName || detail.name}
                zoom={zoom}
                onPdfRenderModeChange={setPdfRenderMode}
              />
            </div>
            {version.note ? (
              <p className="shrink-0 truncate text-sm text-muted" title={version.note}>
                {version.note}
              </p>
            ) : null}
          </>
        )}
      </Panel>

      <div className="flex h-[28rem] min-h-0 flex-col gap-3 xl:h-full">
        <SectionCard
          density="compact"
          icon={<History />}
          title="Version history"
          className="h-auto min-h-0 flex-1"
          bodyClassName="overflow-hidden pt-0"
        >
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {detailPending || awaitingList ? <SideSkeleton /> : null}
            {!detailPending && !awaitingList && (detail?.versions.length ?? 0) === 0 ? (
              <EmptyState
                className="h-full px-4 py-6"
                icon={<History className="size-5" />}
                title={detail ? 'No versions yet' : 'No version open'}
              >
                {detail
                  ? 'Each upload stays here, newest first.'
                  : 'Open a drawing to see every version.'}
              </EmptyState>
            ) : null}
            {detailReady && (detail?.versions.length ?? 0) > 0 ? (
              <ol>
                {detail?.versions.map((item, index) => {
                  const latest = index === 0
                  const selected = item.number === version?.number
                  const last = index === (detail?.versions.length ?? 0) - 1
                  return (
                    <li key={item.number} className="relative flex gap-2">
                      {last ? null : (
                        <span className="absolute top-2.5 bottom-0 left-[3px] w-px bg-line dark:bg-white/15" />
                      )}
                      <span
                        className={cn(
                          'relative z-10 mt-2.5 size-2 shrink-0 rounded-full',
                          latest ? 'bg-forest-600' : 'bg-cream-300 dark:bg-white/25',
                        )}
                      />
                      <button
                        type="button"
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => {
                          setVersionNumber(item.number)
                          setZoom('fit')
                        }}
                        className={cn(
                          'mb-1 flex min-w-0 flex-1 cursor-pointer items-start justify-between gap-3 rounded-lg px-2 py-1.5 text-left',
                          selected
                            ? 'bg-forest-50 dark:bg-forest-500/10'
                            : 'hover:bg-cream-100 dark:hover:bg-white/5',
                        )}
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <VersionChip number={item.number} />
                            <StatusPill status={item.status} />
                          </span>
                          {item.note?.trim() ? (
                            <span className="mt-0.5 block truncate text-xs leading-4 text-ink" title={item.note.trim()}>
                              {item.note.trim()}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 pt-0.5 text-right leading-4">
                          <span className="block text-[11px] whitespace-nowrap text-muted">
                            {formatDateTime(item.uploadedAt)}
                          </span>
                          <span className="block text-[11px] whitespace-nowrap text-muted">
                            by {drawingPersonName(item.uploadedBy)}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            ) : null}
          </div>
        </SectionCard>
        <SectionCard
          density="compact"
          icon={<MessageSquare />}
          title="Comments"
          className="h-auto min-h-0 flex-1"
          bodyClassName="overflow-hidden pt-0"
          actions={
            canComment && version ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="border-forest-500/50 text-forest-700 dark:border-forest-400/40 dark:text-forest-300"
                icon={<Plus className="size-3" />}
                onClick={() => {
                  setComment('')
                  setFormError('')
                  setCommentOpen(true)
                }}
              >
                Add comment
              </Button>
            ) : null
          }
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {detailPending || awaitingList ? <SideSkeleton /> : null}
            {!detailPending && !awaitingList && comments.length === 0 ? (
              <EmptyState
                className="h-full px-4 py-6"
                icon={<MessageSquare className="size-5" />}
                title={version ? 'No comments yet' : 'No comments'}
              >
                {version
                  ? 'Notes on this version stay with the file.'
                  : 'Open a drawing to read or add a comment.'}
              </EmptyState>
            ) : null}
            {detailReady
              ? comments.map((item) => (
              <div key={item._id} className="flex gap-2">
                <Avatar name={drawingPersonName(item.author)} size="sm" className="size-7 text-[10px]" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-xs font-semibold">{drawingPersonName(item.author)}</p>
                    <p className="shrink-0 text-[11px] text-muted">{formatDateTime(item.createdAt)}</p>
                  </div>
                  <p className="mt-0.5 text-xs leading-4 text-muted">{item.body}</p>
                </div>
              </div>
            ))
              : null}
          </div>
        </SectionCard>
        {canApprove && viewingLatest && detail?.status === 'pending_approval' ? (
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <Button type="button" disabled={busy} icon={<Check className="size-4" />} onClick={() => void approve()}>
              Approve
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setFormError('')
                setRemark('')
                setRevisionOpen(true)
              }}
            >
              Request revision
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )

  return (
    <Stack
      className={cn(
        'overflow-hidden',
        embedded
          ? 'h-[calc(100dvh-18rem)] lg:h-[calc(100dvh-16rem)]'
          : 'h-[calc(100dvh-5.75rem)] lg:h-[calc(100dvh-3rem)]',
      )}
    >
      {embedded ? null : (
        <PageHeader
          className="shrink-0"
          breadcrumbs={pageCrumbs(crumb.crm, crumb.design)}
          icon={<Eye className="size-5" />}
          title="Design & approval"
          description="Upload design versions, review them, and keep every older version."
          actions={
            canUpload ? (
              <Button type="button" icon={<Upload className="size-4" />} onClick={openCreate}>
                Upload design
              </Button>
            ) : null
          }
        />
      )}
      <div className="cultivate-filters drawings-filters shrink-0">
        {embedded ? null : (
          <Select
            aria-label="Project"
            className="w-52"
            value={projectId}
            size="sm"
            onChange={(event) => {
              const next = event.target.value
              if (next === projectId) return
              setListLoading(true)
              setPage(1)
              setProjectId(next)
            }}
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project._id} value={project._id}>
                {projectLabel(project)}
              </option>
            ))}
          </Select>
        )}
        <Select
          aria-label="Drawing type"
          className="w-36"
          value={type}
          size="sm"
          onChange={(event) => {
            const next = event.target.value
            if (next === type) return
            setListLoading(true)
            setPage(1)
            setType(next)
          }}
        >
          <option value="">All types</option>
          {DRAWING_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        {!canUpload && !canApprove ? null : designerChips ? (
          <div className="flex flex-nowrap gap-1 max-md:flex-wrap" role="group" aria-label="Status">
            {[
              { id: '', label: 'All' },
              { id: 'revision_requested', label: `Needs your action (${counts.revision_requested ?? 0})` },
              { id: 'approved', label: 'Approved' },
            ].map((chip) => (
              <button
                key={chip.id || 'all'}
                type="button"
                aria-pressed={status === chip.id}
                className={cn(
                  'cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold max-md:min-h-10 max-md:px-3.5',
                  status === chip.id ? 'bg-brand text-white' : 'bg-cream-200 text-muted dark:bg-white/10',
                )}
                onClick={() => {
                  if (status === chip.id) return
                  setListLoading(true)
                  setPage(1)
                  setStatus(chip.id)
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>
        ) : (
          <Select
            aria-label="Status"
            className="w-48"
            value={status}
            size="sm"
            onChange={(event) => {
              const next = event.target.value
              if (next === status) return
              setListLoading(true)
              setPage(1)
              setStatus(next)
            }}
          >
            <option value="">All statuses</option>
            {canApprove ? <option value="pending_approval">Pending approval</option> : null}
            <option value="revision_requested">Revision requested</option>
            <option value="approved">Approved</option>
          </Select>
        )}
      </div>
      {workspace}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Upload drawing"
        icon={<Upload className="size-5" />}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="upload-drawing" disabled={busy}>
              Upload v1
            </Button>
          </>
        }
      >
        <form id="upload-drawing" className="space-y-3" onSubmit={(event) => void submitCreate(event)}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          {embedded ? null : (
            <Field label="Project" htmlFor="new-drawing-project">
              <Select
                id="new-drawing-project"
                value={createForm.projectId}
                required
                onChange={(event) => setCreateForm({ ...createForm, projectId: event.target.value })}
              >
                <option value="">Select a project</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {projectLabel(project)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Type" htmlFor="new-drawing-type">
            <Select
              id="new-drawing-type"
              value={createForm.type}
              onChange={(event) => {
                const nextType = event.target.value as DrawingType
                setCreateForm((current) => ({
                  ...current,
                  type: nextType,
                  name:
                    !current.name.trim() || current.name === defaultDrawingName(current.type)
                      ? defaultDrawingName(nextType)
                      : current.name,
                }))
              }}
            >
              {DRAWING_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Name" htmlFor="new-drawing-name">
            <Input
              id="new-drawing-name"
              required
              value={createForm.name}
              onChange={(event) => setCreateForm({ ...createForm, name: event.target.value })}
            />
          </Field>
          <Field label="Due date" htmlFor="new-drawing-due">
            <Input
              id="new-drawing-due"
              type="date"
              value={createForm.dueDate}
              onChange={(event) => setCreateForm({ ...createForm, dueDate: event.target.value })}
            />
          </Field>
          <FileDrop file={createForm.file} onFile={(file) => setCreateForm({ ...createForm, file })} />
          <Field label="Note" htmlFor="new-drawing-note">
            <Textarea
              id="new-drawing-note"
              value={createForm.note}
              onChange={(event) => setCreateForm({ ...createForm, note: event.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={versionOpen}
        onClose={() => setVersionOpen(false)}
        title={`Upload v${nextVersion}`}
        icon={<Upload className="size-5" />}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setVersionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="upload-version" disabled={busy}>
              Upload v{nextVersion}
            </Button>
          </>
        }
      >
        <form id="upload-version" className="space-y-3" onSubmit={(event) => void submitVersion(event)}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <FileDrop file={versionFile} onFile={setVersionFile} />
          <Field label="What changed?" htmlFor="version-note">
            <Input
              id="version-note"
              required
              value={versionNote}
              onChange={(event) => setVersionNote(event.target.value)}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title="Edit details"
        icon={<Pencil className="size-5" />}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setDetailsOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="drawing-details"
              disabled={busy || !detailsDirty || !editName.trim()}
            >
              Save details
            </Button>
          </>
        }
      >
        <form id="drawing-details" className="space-y-3" onSubmit={(event) => { event.preventDefault(); void saveDetails() }}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <Field label="Name" htmlFor="drawing-name">
            <Input id="drawing-name" value={editName} onChange={(event) => setEditName(event.target.value)} />
          </Field>
          <Field label="Type" htmlFor="drawing-type">
            <Select
              id="drawing-type"
              value={editType}
              onChange={(event) => setEditType(event.target.value as DrawingType)}
            >
              {DRAWING_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="drawing-due">
            <Input
              id="drawing-due"
              type="date"
              value={editDue}
              onChange={(event) => setEditDue(event.target.value)}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={commentOpen}
        onClose={() => setCommentOpen(false)}
        title="Add comment"
        icon={<Plus className="size-5" />}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setCommentOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="drawing-comment" disabled={busy || !comment.trim()}>
              Add comment
            </Button>
          </>
        }
      >
        <form id="drawing-comment" className="space-y-3" onSubmit={(event) => void sendComment(event)}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <Field label="Comment" htmlFor="drawing-comment-body">
            <Textarea
              id="drawing-comment-body"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Add a comment"
              required
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={revisionOpen}
        onClose={() => setRevisionOpen(false)}
        title="Request revision"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setRevisionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="request-revision" disabled={busy}>
              Send back
            </Button>
          </>
        }
      >
        <form id="request-revision" className="space-y-3" onSubmit={(event) => void submitRevision(event)}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <Field label="Remark" htmlFor="revision-remark">
            <Textarea
              id="revision-remark"
              required
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </Stack>
  )
}
