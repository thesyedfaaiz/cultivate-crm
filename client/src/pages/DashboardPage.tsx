import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Home,
  MapPin,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Badge,
  BarChart,
  Button,
  ChartFrame,
  DataTable,
  DonutChart,
  HorizontalBarList,
  LoadingState,
  MetricCard,
  PageHeader,
  PhaseStepper,
  ProgressBar,
  RadialProgress,
  SegmentedControl,
  Stack,
  crumb,
  type DataTableColumn,
} from '../components/ui'
import { api, getErrorMessage } from '../lib/api'
import {
  HEALTH_META,
  aggregateStageProgress,
  buildPortfolio,
  clientsByLocation,
  daysRemaining,
  portfolioStats,
  stageStepperSteps,
  type PortfolioHealth,
  type PortfolioItem,
} from '../lib/commandCenter'
import { useAuthStore } from '../store/authStore'
import type { ClientRecord } from '../types/client'
import { money, type ContractRecord } from '../types/contract'
import type { ProjectRecord } from '../types/project'
import type { QuoteRecord } from '../types/quote'

type ViewMode = 'grid' | 'analytical'

function selectedCardTitle(item: PortfolioItem) {
  if (item.projectTitle) return item.projectTitle
  if (item.projectNumber) return `${item.typeLabel} ${item.projectNumber}`
  return item.name
}

function healthBadge(health: PortfolioHealth) {
  const meta = HEALTH_META[health]
  return <Badge variant={meta.badge}>{meta.label}</Badge>
}

function PortfolioThumb({ item, large = false }: { item: PortfolioItem; large?: boolean }) {
  return (
    <div
      className={
        large
          ? 'relative flex aspect-[4/3] w-full items-end overflow-hidden rounded-[18px] bg-gradient-to-br from-forest-800 via-forest-700 to-forest-900 p-4 text-white'
          : 'flex size-12 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-sm font-bold text-forest-700 dark:bg-forest-500/20 dark:text-forest-300'
      }
    >
      {large ? (
        <>
          <span className="absolute top-3 left-3 rounded-full bg-forest-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
            #{String(item.index).padStart(2, '0')}
          </span>
          <div>
            <div className="text-lg font-extrabold tracking-tight">
              {item.projectNumber ?? item.name}
            </div>
            <div className="text-sm text-white/75">{item.typeLabel}</div>
          </div>
        </>
      ) : (
        String(item.index).padStart(2, '0')
      )}
    </div>
  )
}

function formatCardDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export function DashboardPage() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const organization = useAuthStore((state) => state.organization)
  const hasPermission = useAuthStore((state) => state.hasPermission)

  const canViewClients = hasPermission('clients.view')
  const canViewContracts = hasPermission('contracts.view')
  const canViewQuotes = hasPermission('quotes.view')
  const canViewProjects = hasPermission('projects.view')

  const [view, setView] = useState<ViewMode>('grid')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [clients, setClients] = useState<ClientRecord[]>([])
  const [contracts, setContracts] = useState<ContractRecord[]>([])
  const [quotes, setQuotes] = useState<QuoteRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const requests: Array<Promise<unknown>> = []
        if (canViewClients) {
          requests.push(
            api
              .get<{ success: boolean; data: ClientRecord[] }>('/clients')
              .then((res) => setClients(res.data.data))
              .catch(() => setClients([])),
          )
        }
        if (canViewContracts) {
          requests.push(
            api
              .get<{ success: boolean; data: ContractRecord[] }>('/contracts')
              .then((res) => setContracts(res.data.data))
              .catch(() => setContracts([])),
          )
        }
        if (canViewQuotes) {
          requests.push(
            api
              .get<{ success: boolean; data: QuoteRecord[] }>('/quotes')
              .then((res) => setQuotes(res.data.data))
              .catch(() => setQuotes([])),
          )
        }
        if (canViewProjects) {
          requests.push(
            api
              .get<{ success: boolean; data: ProjectRecord[] }>('/projects')
              .then((res) => setProjects(res.data.data))
              .catch(() => setProjects([])),
          )
        }
        await Promise.all(requests)
        setError('')
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [canViewClients, canViewContracts, canViewQuotes, canViewProjects])

  const portfolio = useMemo(
    () => buildPortfolio({ clients, contracts, quotes, projects }),
    [clients, contracts, quotes, projects],
  )
  const stats = useMemo(() => portfolioStats(portfolio), [portfolio])
  const locationBars = useMemo(() => clientsByLocation(portfolio), [portfolio])
  const stageBars = useMemo(() => aggregateStageProgress(projects), [projects])

  useEffect(() => {
    if (!portfolio.length) {
      setSelectedId(null)
      return
    }
    if (!selectedId || !portfolio.some((item) => item.id === selectedId)) {
      setSelectedId(portfolio[0]?.id ?? null)
    }
  }, [portfolio, selectedId])

  const selected = portfolio.find((item) => item.id === selectedId) ?? null

  const recentColumns: Array<DataTableColumn<PortfolioItem>> = [
    {
      id: 'index',
      header: '#',
      className: 'w-16',
      cell: (item) => (
        <span className="font-semibold text-muted">#{String(item.index).padStart(2, '0')}</span>
      ),
    },
    {
      id: 'name',
      header: 'Client / project',
      cell: (item) => (
        <div className="min-w-0">
          <strong className="block truncate">{item.name}</strong>
          <div className="truncate text-sm text-muted">
            {item.projectNumber ? `${item.projectNumber} · ${item.typeLabel}` : item.typeLabel}
          </div>
        </div>
      ),
    },
    {
      id: 'progress',
      header: 'Progress',
      className: 'w-44',
      cell: (item) => (
        <div className="min-w-[8rem]">
          <div className="mb-1 text-xs font-semibold text-muted">
            {item.hasProgress ? `${item.progressPercent}%` : '—'}
          </div>
          <ProgressBar
            value={item.progressPercent}
            empty={!item.hasProgress}
            size="sm"
            tone={HEALTH_META[item.health].tone}
          />
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-32',
      cell: (item) => healthBadge(item.health),
    },
    {
      id: 'location',
      header: 'Location',
      className: 'w-36',
      cell: (item) => <span className="truncate">{item.locationName}</span>,
    },
  ]

  if (loading) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.here('Command Center')]}
          title="Command Center"
          description="Loading portfolio…"
        />
        <LoadingState label="Loading command center…" />
      </Stack>
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Command Center')]}
        title="Command Center"
        description={`Portfolio overview for ${organization?.name ?? 'your workspace'}${
          user?.firstName ? ` · ${user.firstName}` : ''
        }`}
        actions={
          <SegmentedControl
            value={view}
            onChange={(id) => setView(id as ViewMode)}
            items={[
              { id: 'grid', label: 'Grid' },
              { id: 'analytical', label: 'Analytical' },
            ]}
          />
        }
      />

      {error ? <AlertBanner message={error} /> : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Residences"
          value={stats.total}
          hint="Clients in portfolio"
          icon={<Home className="size-5" />}
          tone="forest"
          highlight
        />
        <MetricCard
          label="On Track"
          value={stats.onTrack}
          hint={`${stats.onTrackPct}% of total`}
          icon={<CheckCircle2 className="size-5" />}
          tone="forest"
          emptySpark
        />
        <MetricCard
          label="Attention"
          value={stats.attention}
          hint={`${stats.attentionPct}% of total`}
          icon={<AlertTriangle className="size-5" />}
          tone="orange"
          emptySpark
        />
        <MetricCard
          label="At Risk"
          value={stats.atRisk}
          hint={`${stats.atRiskPct}% of total`}
          icon={<TriangleAlert className="size-5" />}
          tone="danger"
          emptySpark
        />
      </div>

      {view === 'grid' ? (
        <GridView
          items={portfolio}
          selected={selected}
          onSelect={setSelectedId}
          onOpenClient={(id) => navigate(`/app/clients/${id}`)}
          onOpenProject={(id) => navigate(`/app/projects/${id}`)}
        />
      ) : (
        <AnalyticalView
          stats={stats}
          items={portfolio}
          locationBars={locationBars}
          stageBars={stageBars}
          columns={recentColumns}
          onRowClick={(item) => navigate(`/app/clients/${item.id}`)}
        />
      )}
    </Stack>
  )
}

function AlertBanner({ message }: { message: string }) {
  return (
    <div className="rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-danger dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      {message}
    </div>
  )
}

function GridView({
  items,
  selected,
  onSelect,
  onOpenClient,
  onOpenProject,
}: {
  items: PortfolioItem[]
  selected: PortfolioItem | null
  onSelect: (id: string) => void
  onOpenClient: (id: string) => void
  onOpenProject: (id: string) => void
}) {
  return (
    <Stack className="gap-5">
      {items.length === 0 ? (
        <ChartFrame title="Portfolio grid" description="No clients in the portfolio yet.">
          <p className="text-sm text-muted">
            Add clients and start projects from signed contracts to populate the command center.
          </p>
          <div className="mt-4">
            <Link
              to="/app/clients"
              className="inline-flex rounded-full bg-forest-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Go to clients
            </Link>
          </div>
        </ChartFrame>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8">
          {items.map((item) => {
            const active = selected?.id === item.id
            const meta = HEALTH_META[item.health]
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={
                  active
                    ? 'rounded-2xl border-2 border-forest-600 bg-forest-50 p-2.5 text-left shadow-[0_10px_24px_rgba(21,47,18,0.12)] dark:bg-forest-500/10'
                    : 'rounded-2xl border border-line/80 bg-cream-50 p-2.5 text-left transition hover:border-gold-400/50'
                }
              >
                <div className="flex items-start gap-2.5">
                  <PortfolioThumb item={item} />
                  <div className="min-w-0 flex-1 text-right">
                    <div className="text-xs font-bold text-ink">
                      #{String(item.index).padStart(2, '0')}
                    </div>
                    <div className="text-xs font-semibold text-muted">
                      {item.hasProgress ? `${item.progressPercent}%` : '—'}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5">
                  <ProgressBar
                    value={item.progressPercent}
                    empty={!item.hasProgress}
                    size="xs"
                    tone={meta.tone}
                  />
                </div>
              </button>
            )
          })}
        </div>
      )}

      {selected ? <SelectedPortfolioCard
        selected={selected}
        onOpenClient={onOpenClient}
        onOpenProject={onOpenProject}
      /> : null}
    </Stack>
  )
}

function SelectedPortfolioCard({
  selected,
  onOpenClient,
  onOpenProject,
}: {
  selected: PortfolioItem
  onOpenClient: (id: string) => void
  onOpenProject: (id: string) => void
}) {
  const remaining = daysRemaining(selected.targetCompletionDate)
  const currentStage = selected.stages.find((stage) => stage.status === 'in_progress')
  const meta = HEALTH_META[selected.health]

  return (
    <div className="overflow-hidden rounded-[22px] border border-line/80 bg-cream-50 shadow-[0_14px_40px_rgba(21,47,18,0.1)]">
      <div className="grid gap-0 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="border-b border-line/70 p-4 lg:border-r lg:border-b-0">
          <PortfolioThumb item={selected} large />
        </div>

        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-extrabold tracking-tight text-ink">
                  {selectedCardTitle(selected)}
                </h3>
                <Badge variant="muted" icon={<Building2 className="size-3.5" />}>
                  {currentStage?.name ?? selected.typeLabel}
                </Badge>
                {healthBadge(selected.health)}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted">
                <MapPin className="size-3.5 shrink-0" />
                <span>{selected.locationName}</span>
                {selected.projectNumber ? (
                  <span className="text-muted/70">· {selected.projectNumber}</span>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right">
                <div className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Oversight
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Users className="size-3.5 text-muted" />
                  {selected.locationName}
                </div>
              </div>
              <Button
                type="button"
                onClick={() =>
                  selected.projectId
                    ? onOpenProject(selected.projectId)
                    : onOpenClient(selected.id)
                }
              >
                View Details →
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)] md:items-end">
            <div>
              <div className="text-xs font-semibold tracking-wide text-muted uppercase">
                Project Progress
              </div>
              <div className="mt-1 text-3xl font-extrabold tracking-tight text-ink">
                {selected.hasProgress ? `${selected.progressPercent}%` : '—'}
              </div>
              <ProgressBar
                className="mt-2 max-w-xs"
                value={selected.progressPercent}
                empty={!selected.hasProgress}
                size="lg"
                tone={meta.tone}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <CalendarDays className="size-3.5" />
                  Start Date
                </div>
                <div className="mt-1.5 text-sm font-bold text-ink">
                  {formatCardDate(selected.startDate)}
                </div>
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <CalendarDays className="size-3.5" />
                  Target Completion
                </div>
                <div className="mt-1.5 text-sm font-bold text-ink">
                  {formatCardDate(selected.targetCompletionDate)}
                </div>
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <Clock3 className="size-3.5" />
                  Days Remaining
                </div>
                <div
                  className={
                    remaining == null
                      ? 'mt-1.5 text-sm font-bold text-ink'
                      : remaining < 0
                        ? 'mt-1.5 text-sm font-bold text-danger'
                        : 'mt-1.5 text-sm font-bold text-forest-700 dark:text-forest-300'
                  }
                >
                  {remaining == null
                    ? '—'
                    : remaining < 0
                      ? `${Math.abs(remaining)} days overdue`
                      : `${remaining} days`}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-line/70 pt-4">
            {selected.stages.length > 0 ? (
              <PhaseStepper steps={stageStepperSteps(selected.stages)} />
            ) : (
              <p className="rounded-2xl border border-dashed border-line/80 bg-cream-100/60 px-4 py-5 text-sm text-muted">
                No stages on this project yet. Add stages on the project page to populate this
                timeline.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function AnalyticalView({
  stats,
  items,
  locationBars,
  stageBars,
  columns,
  onRowClick,
}: {
  stats: ReturnType<typeof portfolioStats>
  items: PortfolioItem[]
  locationBars: Array<{ id: string; label: string; value: number }>
  stageBars: Array<{ id: string; label: string; value: number }>
  columns: Array<DataTableColumn<PortfolioItem>>
  onRowClick: (item: PortfolioItem) => void
}) {
  return (
    <Stack className="gap-5">
      <div className="grid gap-4 xl:grid-cols-3">
        <ChartFrame title="Status distribution" description="Portfolio health from live CRM data">
          <DonutChart
            slices={[
              {
                id: 'on_track',
                label: 'On Track',
                value: stats.onTrack,
                tone: 'forest',
              },
              {
                id: 'attention',
                label: 'Attention',
                value: stats.attention,
                tone: 'orange',
              },
              {
                id: 'at_risk',
                label: 'At Risk',
                value: stats.atRisk,
                tone: 'danger',
              },
            ]}
            centerLabel="Total"
            emptyMessage="No residences yet"
          />
        </ChartFrame>

        <ChartFrame
          title="Completion progress"
          description="Average progress across real project stages in the portfolio"
        >
          <div className="grid gap-5 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-center">
            <RadialProgress
              value={stats.portfolioCompletion}
              empty={stats.projectsWithStages === 0}
              label="Portfolio completion"
            />
            {stageBars.length > 0 ? (
              <HorizontalBarList
                items={stageBars.map((stage) => ({
                  id: stage.id,
                  label: stage.label,
                  value: stage.value,
                  tone: 'forest',
                }))}
              />
            ) : (
              <p className="rounded-2xl border border-dashed border-line/80 bg-cream-100/60 px-4 py-6 text-sm text-muted">
                No project stages yet. When projects have stages, this card shows average completion
                by stage name across the portfolio.
              </p>
            )}
          </div>
        </ChartFrame>

        <ChartFrame title="Clients by location" description="Distribution across operating locations">
          <BarChart
            items={locationBars.map((item) => ({
              id: item.id,
              label: item.label,
              value: item.value,
              tone: 'forest',
            }))}
            emptyMessage="No location data yet"
          />
        </ChartFrame>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <ChartFrame
          title="Project locations"
          description="Map pins arrive with project geo data later"
          actions={
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <MapPin className="size-4" />
              Locations summary
            </span>
          }
        >
          {locationBars.length === 0 ? (
            <p className="text-sm text-muted">No locations with clients yet.</p>
          ) : (
            <ul className="space-y-3">
              {locationBars.map((location) => (
                <li
                  key={location.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line/70 bg-cream-100/70 px-3.5 py-3"
                >
                  <div className="inline-flex min-w-0 items-center gap-2">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300">
                      <MapPin className="size-4" />
                    </span>
                    <span className="truncate font-semibold text-ink">{location.label}</span>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-muted">
                    {location.value} client{location.value === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ChartFrame>

        <ChartFrame
          title="Recent portfolio"
          description="Progress comes from each client’s active project stages"
          actions={
            <Link
              to="/app/projects"
              className="text-sm font-semibold text-forest-700 hover:underline dark:text-gold-300"
            >
              View all projects →
            </Link>
          }
          bodyClassName="pt-3"
        >
          <DataTable
            columns={columns}
            data={items.slice(0, 8)}
            getRowId={(item) => item.id}
            emptyMessage="No clients in the portfolio yet."
            onRowClick={onRowClick}
          />
        </ChartFrame>
      </div>
    </Stack>
  )
}
