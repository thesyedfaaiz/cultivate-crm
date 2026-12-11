import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Eye,
  FileText,
  FolderKanban,
  Layers,
  Upload,
  Users,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Avatar,
  Button,
  DataTable,
  EmptyState,
  ListSkeleton,
  PageHeader,
  SectionCard,
  Stack,
  StatSkeleton,
  crumb,
  pageCrumbs,
  type DataTableColumn,
} from '../../components/ui'
import { StoredImage } from '../../components/files/StoredFile'
import { getErrorMessage } from '../../lib/api'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/formatDate'
import { drawingsService } from '../../services'
import {
  drawingPersonName,
  type DrawingActivity,
  type DrawingDashboard,
  type DrawingProjectRow,
  type DrawingSummary,
  type DrawingWorkloadRow,
} from '../../types/drawing'
function Thumb({ item, className }: { item: DrawingSummary; className?: string }) {
  if (item.contentType.startsWith('image/') && item.fileId) {
    return (
      <StoredImage
        fileId={item.fileId}
        alt=""
        className={cn('size-14 shrink-0 rounded-xl object-cover', className)}
      />
    )
  }
  return (
    <span
      className={cn(
        'inline-flex size-14 shrink-0 items-center justify-center rounded-xl bg-cream-200 text-muted dark:bg-white/10',
        className,
      )}
    >
      <FileText className="size-5" />
    </span>
  )
}

function ActivityList({ items, loading = false }: { items: DrawingActivity[]; loading?: boolean }) {
  if (loading) return <ListSkeleton rows={4} />
  if (items.length === 0) return <EmptyState compact>No recent activity.</EmptyState>
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <div key={item.id} className="flex items-start gap-3">
          <Avatar name={item.userName} size="sm" />
          <div className="min-w-0">
            <p className="text-sm leading-5">
              <span className="font-bold">{item.userName}</span> {activityAction(item)}
            </p>
            <p className="mt-0.5 text-xs text-muted">{formatDateTime(item.at)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

function DueList({ items, loading = false }: { items: DrawingSummary[]; loading?: boolean }) {
  const navigate = useNavigate()
  if (loading) return <ListSkeleton rows={3} />
  if (items.length === 0) return <EmptyState compact>No open due dates.</EmptyState>
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const chip = dueChip(item.dueDate)
        return (
          <button
            key={item._id}
            type="button"
            className="flex w-full cursor-pointer items-center gap-3 text-left"
            onClick={() => navigate(`/app/drawings?projectId=${item.projectId}&drawingId=${item._id}`)}
          >
            <span
              className={cn(
                'inline-flex w-12 shrink-0 flex-col items-center rounded-lg px-1 py-1 leading-none',
                item.overdue
                  ? 'bg-red-500/10 text-danger'
                  : 'bg-forest-500/10 text-forest-700 dark:text-forest-300',
              )}
            >
              <span className="text-[10px] font-semibold">{chip.month}</span>
              <span className="text-sm font-extrabold">{chip.day}</span>
            </span>
            <span className="min-w-0 truncate text-sm font-medium">
              {item.name}, {item.projectTitle}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function useDrawingDashboard() {
  const [data, setData] = useState<DrawingDashboard | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void drawingsService
      .dashboard()
      .then((next) => {
        if (!cancelled) setData(next)
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { data, error, loading }
}

function dueChip(value?: string) {
  if (!value) return { month: '—', day: '' }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return { month: '—', day: '' }
  return {
    month: date.toLocaleDateString('en-US', { month: 'short' }),
    day: String(date.getDate()),
  }
}

function activityAction(item: DrawingActivity) {
  if (item.kind === 'approve') return `approved ${item.drawingName}.`
  if (item.kind === 'revision') return `requested a revision on ${item.drawingName}.`
  if (item.kind === 'comment') return `commented on ${item.drawingName}.`
  return `uploaded a new version of ${item.drawingName}.`
}

function DesignerStat({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: number
  icon: ReactNode
  tone?: 'warm' | 'danger'
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-2xl border px-4 py-3.5',
        tone === 'warm' && 'border-orange-200/80 bg-orange-50 dark:border-orange-400/25 dark:bg-orange-500/10',
        tone === 'danger' && 'border-red-200/80 bg-red-50 dark:border-red-400/25 dark:bg-red-500/10',
        !tone && 'border-line bg-white dark:border-white/10 dark:bg-white/5',
      )}
    >
      <span
        className={cn(
          'inline-flex size-11 shrink-0 items-center justify-center rounded-full',
          tone === 'warm' && 'bg-orange-100 text-orange-500 dark:bg-orange-500/20 dark:text-orange-300',
          tone === 'danger' && 'bg-red-100 text-danger dark:bg-red-500/20',
          !tone && 'bg-forest-500/10 text-forest-600 dark:bg-forest-500/20 dark:text-forest-300',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{label}</p>
        <p
          className={cn(
            'text-2xl leading-tight font-extrabold tracking-tight',
            tone === 'warm' && 'text-orange-500 dark:text-orange-300',
            tone === 'danger' && 'text-danger',
            !tone && 'text-forest-600 dark:text-forest-300',
          )}
        >
          {value}
        </p>
      </div>
    </div>
  )
}

export function DesignerDashboard() {
  const navigate = useNavigate()
  const { data, error, loading } = useDrawingDashboard()
  const projectColumns: Array<DataTableColumn<DrawingProjectRow>> = [
    { id: 'project', header: 'Project', cell: (row) => row.title },
    { id: 'client', header: 'Client', cell: (row) => row.clientName || '—' },
    {
      id: 'drawings',
      header: 'Drawings',
      className: 'w-28',
      cell: (row) => row.drawings,
    },
  ]
  const cards = data?.cards

  return (
    <Stack className="h-[calc(100dvh-5.75rem)] gap-4 overflow-y-auto lg:h-[calc(100dvh-3rem)] xl:overflow-hidden">
      <PageHeader
        className="shrink-0"
        breadcrumbs={pageCrumbs(crumb.crm, crumb.here('Dashboard'))}
        title="Dashboard"
        description="Your drawings and assigned projects."
      />
      {error ? <Alert variant="error" className="shrink-0">{error}</Alert> : null}
      {loading && !data ? (
        <div className="grid shrink-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <StatSkeleton key={index} />
          ))}
        </div>
      ) : (
        <div className="grid shrink-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
          <DesignerStat
            label="Assigned projects"
            value={cards?.assignedProjects ?? 0}
            icon={<FolderKanban className="size-5" />}
          />
          <DesignerStat
            label="Needs your action"
            value={cards?.needsAction ?? 0}
            icon={<AlertTriangle className="size-5" />}
            tone="warm"
          />
          <DesignerStat
            label="Waiting for approval"
            value={cards?.waiting ?? 0}
            icon={<Layers className="size-5" />}
          />
          <DesignerStat
            label="Approved this month"
            value={cards?.approvedThisMonth ?? 0}
            icon={<CheckCircle2 className="size-5" />}
          />
        </div>
      )}
      <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.85fr)]">
        <div className="flex min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
          <SectionCard
            icon={<AlertTriangle />}
            title="Needs your action"
            className="h-auto xl:min-h-0 xl:flex-[0_0_40%]"
            bodyClassName="space-y-3 overflow-y-auto pt-0"
          >
            {loading && !data ? (
              <ListSkeleton rows={2} />
            ) : (data?.needsAction.length ?? 0) === 0 ? (
              <EmptyState compact>No drawings are waiting on a new version.</EmptyState>
            ) : (
              data?.needsAction.map((item) => (
                <div key={item._id} className="flex items-center gap-3 py-1">
                  <Thumb item={item} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      {item.name} v{item.currentVersionNumber} – {item.projectTitle}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-300">
                      <span className="size-1.5 rounded-full bg-orange-500" />
                      Revision requested
                    </p>
                    {item.revisionRemark ? (
                      <p className="truncate text-xs text-muted">{item.revisionRemark}</p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 border-forest-500 text-forest-700 hover:bg-forest-500/10 dark:border-forest-400 dark:text-forest-300"
                    icon={<Upload className="size-3.5" />}
                    onClick={() =>
                      navigate(`/app/drawings?projectId=${item.projectId}&drawingId=${item._id}&version=1`)
                    }
                  >
                    Upload new version
                  </Button>
                </div>
              ))
            )}
          </SectionCard>
          <SectionCard
            icon={<FolderKanban />}
            title="My projects"
            className="h-auto xl:min-h-0 xl:flex-1"
            bodyClassName="overflow-hidden pt-0"
          >
            <DataTable
              className="min-h-0 flex-1"
              bodyScroll
              columns={projectColumns}
              data={data?.projects ?? []}
              getRowId={(row) => row.projectId}
              loading={loading}
              emptyMessage="No assigned projects yet."
              onRowClick={(row) => navigate(`/app/projects/${row.projectId}?tab=drawings`)}
            />
          </SectionCard>
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
          <SectionCard
            icon={<CalendarDays />}
            title="Upcoming due dates"
            className="h-auto xl:min-h-0 xl:flex-[0_0_34%]"
            bodyClassName="overflow-y-auto pt-0"
          >
            <DueList items={data?.dueDates ?? []} loading={loading && !data} />
          </SectionCard>
          <SectionCard
            icon={<Clock3 />}
            title="Recent activity"
            className="h-auto xl:min-h-0 xl:flex-1"
            bodyClassName="overflow-y-auto pt-0"
          >
            <ActivityList items={data?.activity ?? []} loading={loading && !data} />
          </SectionCard>
        </div>
      </div>
    </Stack>
  )
}

export function ReviewerDashboard() {
  const navigate = useNavigate()
  const { data, error, loading } = useDrawingDashboard()
  const workloadColumns: Array<DataTableColumn<DrawingWorkloadRow>> = [
    { id: 'name', header: 'Designer', cell: (row) => row.name },
    { id: 'open', header: 'Open drawings', cell: (row) => row.open },
    { id: 'pending', header: 'Pending approval', cell: (row) => row.pending },
    { id: 'revisions', header: 'Revisions requested', cell: (row) => row.revisions },
  ]

  const cards = data?.cards

  return (
    <Stack className="h-[calc(100dvh-5.75rem)] gap-4 overflow-y-auto lg:h-[calc(100dvh-3rem)] xl:overflow-hidden">
      <PageHeader
        className="shrink-0"
        breadcrumbs={pageCrumbs(crumb.crm, crumb.here('Dashboard'))}
        title="Dashboard"
        description="Review and approve project drawings."
      />
      {error ? <Alert variant="error" className="shrink-0">{error}</Alert> : null}
      {loading && !data ? (
        <div className="grid shrink-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <StatSkeleton key={index} />
          ))}
        </div>
      ) : (
        <div className="grid shrink-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
          <DesignerStat
            label="Pending your approval"
            value={cards?.pending ?? 0}
            icon={<Clock3 className="size-5" />}
          />
          <DesignerStat
            label="Revisions requested"
            value={cards?.revisions ?? 0}
            icon={<AlertTriangle className="size-5" />}
            tone="warm"
          />
          <DesignerStat
            label="Approved this month"
            value={cards?.approvedThisMonth ?? 0}
            icon={<CheckCircle2 className="size-5" />}
          />
          <DesignerStat
            label="Overdue drawings"
            value={cards?.overdue ?? 0}
            icon={<AlertTriangle className="size-5" />}
            tone="danger"
          />
        </div>
      )}
      <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.85fr)]">
        <div className="flex min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
          <SectionCard
            icon={<Eye />}
            title="Awaiting your review"
            className="h-auto xl:min-h-0 xl:flex-[0_0_40%]"
            bodyClassName="space-y-3 overflow-y-auto pt-0"
          >
              {loading && !data ? (
                <ListSkeleton rows={2} />
              ) : (data?.needsAction.length ?? 0) === 0 ? (
                <EmptyState compact>Nothing is waiting for approval.</EmptyState>
              ) : (
                data?.needsAction.map((item) => (
                  <div key={item._id} className="flex items-center gap-3 py-1">
                    <Thumb item={item} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">
                        {item.name} v{item.currentVersionNumber} – {item.projectTitle}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-300">
                        <span className="size-1.5 rounded-full bg-orange-500" />
                        Pending approval
                      </p>
                      {item.uploadedBy ? (
                        <p className="truncate text-xs text-muted">
                          {drawingPersonName(item.uploadedBy)}
                          {item.uploadedAt ? ` · ${formatDateTime(item.uploadedAt)}` : ''}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0 border-forest-500 text-forest-700 hover:bg-forest-500/10 dark:border-forest-400 dark:text-forest-300"
                      icon={<Eye className="size-3.5" />}
                      onClick={() => navigate(`/app/drawings?projectId=${item.projectId}&drawingId=${item._id}`)}
                    >
                      Review
                    </Button>
                  </div>
                ))
              )}
          </SectionCard>
          <SectionCard
            icon={<Users />}
            title="Designer workload"
            className="h-auto xl:min-h-0 xl:flex-1"
            bodyClassName="overflow-hidden pt-0"
          >
            <DataTable
              className="min-h-0 flex-1"
              bodyScroll
              columns={workloadColumns}
              data={data?.workload ?? []}
              getRowId={(row) => row.userId}
              loading={loading}
              emptyMessage="No designers are assigned on these projects."
            />
          </SectionCard>
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:h-full xl:min-h-0">
          <SectionCard
            icon={<CalendarDays />}
            title="Upcoming due dates"
            className="h-auto xl:min-h-0 xl:flex-[0_0_34%]"
            bodyClassName="overflow-y-auto pt-0"
          >
            <DueList items={data?.dueDates ?? []} loading={loading && !data} />
          </SectionCard>
          <SectionCard
            icon={<Clock3 />}
            title="Recent activity"
            className="h-auto xl:min-h-0 xl:flex-1"
            bodyClassName="overflow-y-auto pt-0"
          >
            <ActivityList items={data?.activity ?? []} loading={loading && !data} />
          </SectionCard>
        </div>
      </div>
    </Stack>
  )
}
