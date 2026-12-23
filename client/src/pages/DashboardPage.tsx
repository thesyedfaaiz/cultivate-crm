import { Suspense, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  Clock3,
  DollarSign,
  FolderKanban,
  HardHat,
  Layers,
  LayoutDashboard,
  Map,
  MapPin,
  PieChart,
  RefreshCw,
  TriangleAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Badge,
  BarChart,
  Button,
  Alert,
  DataTable,
  DonutChart,
  EmptyState,
  MarkerMap,
  PageHeader,
  PageKpis,
  SectionCard,
  Tooltip,
  PanelSkeleton,
  PhaseStepper,
  ProgressBar,
  SegmentedControl,
  Select,
  Stack,
  TableName,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
  type MapMarker,
} from '../components/ui'
import { getErrorMessage } from '../lib/api'
import { createdAtColumn } from '../lib/createdAtColumn'
import { formatDate } from '../lib/formatDate'
import { collectPages } from '../services/pagination'
import { cn } from '../lib/cn'
import {
  clientsService,
  contractsService,
  projectsService,
  quotesService,
  reportsService,
} from '../services'
import { LocationScorecardsSection } from './dashboard/LocationScorecardsSection'
import { locationSummaryKpiItems } from './dashboard/locationSummaryKpis'
import type { LocationScorecardsResponse } from '../types/reports'
import {
  HEALTH_META,
  buildPortfolio,
  clientsByLocation,
  daysRemaining,
  isWorkCategory,
  OPEN_QUOTE_STATUSES,
  portfolioFromProjects,
  portfolioStats,
  profitCostAnalysis,
  recordsForWorkCategory,
  stageStepperSteps,
  workDistribution,
  type PortfolioHealth,
  type ProfitCostAnalysis,
  type PortfolioItem,
  type WorkCategory,
} from '../lib/commandCenter'
import { useAuthStore } from '../store/authStore'
import type { ClientRecord } from '../types/client'
import { money, type ContractRecord } from '../types/contract'
import type { ProjectRecord } from '../types/project'
import { WORK_CATALOG } from '../lib/workCatalog'
import type { QuoteRecord } from '../types/quote'
import { filterRecordsByLocation } from '../lib/commandCenterLocation'

type ViewMode = 'grid' | 'analytical' | 'locations'

function selectedCardTitle(item: PortfolioItem) {
  if (item.quoteOnly) return item.name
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
          ? 'relative flex aspect-[4/3] w-full items-end overflow-hidden rounded-[18px] border border-forest-300/40 bg-gradient-to-br from-forest-50 via-forest-100 to-forest-200/80 p-4 text-forest-800 dark:border-forest-400/20 dark:from-forest-800 dark:via-forest-900 dark:to-forest-950 dark:text-forest-50'
          : 'flex size-12 shrink-0 items-center justify-center rounded-xl border border-forest-300/35 bg-forest-100/70 text-sm font-bold text-forest-700 backdrop-blur-md dark:border-forest-400/25 dark:bg-forest-500/20 dark:text-forest-300'
      }
    >
      {large ? (
        <>
          <span className="absolute top-3 left-3 rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-white shadow-sm">
            #{String(item.index).padStart(2, '0')}
          </span>
          <div>
            <div className="text-lg font-extrabold tracking-tight">
              {item.quoteOnly ? item.name : (item.projectNumber ?? item.name)}
            </div>
            <div className="text-sm text-forest-700/75 dark:text-forest-100/70">
              {item.quoteOnly ? `${item.typeLabel} quote` : item.typeLabel}
            </div>
          </div>
        </>
      ) : (
        String(item.index).padStart(2, '0')
      )}
    </div>
  )
}

function formatCardDate(value?: string) {
  return formatDate(value)
}

export function DashboardPage() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const organization = useAuthStore((state) => state.organization)
  const locations = useAuthStore((state) => state.locations)
  const hasPermission = useAuthStore((state) => state.hasPermission)

  const canViewClients = hasPermission('clients.view')
  const canViewContracts = hasPermission('contracts.view')
  const canViewQuotes = hasPermission('quotes.view')
  const canViewProjects = hasPermission('projects.view')
  const canAnalytical = hasPermission('dashboard.analytical')
  const canPipeline = hasPermission('financials.view')
  const canViewFinance = hasPermission('payments.view')
  const canOpenProjects = hasPermission('projects.view')
  const openQuotesOnly =
    canAnalytical && canViewQuotes && !canPipeline && !canViewContracts && !canViewProjects

  const [view, setView] = useState<ViewMode>(canAnalytical ? 'analytical' : 'grid')
  const [workCategory, setWorkCategory] = useState<WorkCategory | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [ready, setReady] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [error, setError] = useState('')
  const [clients, setClients] = useState<ClientRecord[]>([])
  const [contracts, setContracts] = useState<ContractRecord[]>([])
  const [quotes, setQuotes] = useState<QuoteRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [scorecards, setScorecards] = useState<LocationScorecardsResponse | null>(null)
  const [scorecardsLoading, setScorecardsLoading] = useState(false)
  const [branchFilter, setBranchFilter] = useState('')
  const [scorecardFrom, setScorecardFrom] = useState('')
  const [scorecardTo, setScorecardTo] = useState('')

  const scorecardParams = useMemo(
    () => ({
      locationId: branchFilter || undefined,
      from: scorecardFrom || undefined,
      to: scorecardTo || undefined,
    }),
    [branchFilter, scorecardFrom, scorecardTo],
  )

  const locationTotalsLabel = branchFilter ? 'Branch total' : 'Company total'

  const locationKpis = useMemo(
    () =>
      locationSummaryKpiItems(
        scorecards,
        {
          active: <FolderKanban className="size-5" />,
          onTrack: <CheckCircle2 className="size-5" />,
          attention: <AlertTriangle className="size-5" />,
          atRisk: <TriangleAlert className="size-5" />,
          outstanding: <Wallet className="size-5" />,
          openRevenue: <DollarSign className="size-5" />,
          expectedProfit: <TrendingUp className="size-5" />,
          mrr: <RefreshCw className="size-5" />,
        },
        { showFinancials: canPipeline, totalsLabel: locationTotalsLabel },
      ),
    [scorecards, canPipeline, locationTotalsLabel],
  )

  useEffect(() => {
    if (!canAnalytical) {
      setScorecards(null)
      return
    }
    let cancelled = false
    setScorecardsLoading(true)
    void reportsService
      .locationScorecards(scorecardParams)
      .then((payload) => {
        if (!cancelled) setScorecards(payload)
      })
      .catch(() => {
        if (!cancelled) setScorecards(null)
      })
      .finally(() => {
        if (!cancelled) setScorecardsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [canAnalytical, reloadKey, scorecardParams])

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const requests: Array<Promise<unknown>> = []
        if (canViewClients) {
          requests.push(
            collectPages((paging) => clientsService.list(paging))
              .then(setClients)
              .catch(() => setClients([])),
          )
        }
        if (canViewContracts) {
          requests.push(
            collectPages((paging) => contractsService.list(paging))
              .then(setContracts)
              .catch(() => setContracts([])),
          )
        }
        if (canViewQuotes) {
          requests.push(
            collectPages((paging) => quotesService.list(paging))
              .then(setQuotes)
              .catch(() => setQuotes([])),
          )
        }
        if (canViewProjects) {
          requests.push(
            collectPages((paging) => projectsService.list(paging))
              .then(setProjects)
              .catch(() => setProjects([])),
          )
        }
        await Promise.all(requests)
        setError('')
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
        setReady(true)
      }
    }
    void load()
  }, [canViewClients, canViewContracts, canViewQuotes, canViewProjects, reloadKey])

  const branchScoped = useMemo(
    () =>
      filterRecordsByLocation({
        clients,
        contracts,
        quotes,
        projects,
        locationId: branchFilter,
      }),
    [branchFilter, clients, contracts, projects, quotes],
  )
  const scoped = useMemo(
    () =>
      recordsForWorkCategory({
        ...branchScoped,
        category: workCategory,
      }),
    [branchScoped, workCategory],
  )
  const analyticalRecords = useMemo(() => {
    if (!openQuotesOnly) return scoped
    const openQuotes = scoped.quotes.filter((quote) => OPEN_QUOTE_STATUSES.includes(quote.status))
    const clientIds = new Set(
      openQuotes.map((quote) =>
        typeof quote.clientId === 'string' ? quote.clientId : quote.clientId?._id,
      ),
    )
    return {
      ...scoped,
      quotes: openQuotes,
      contracts: [],
      projects: [],
      clients: scoped.clients.filter((client) => clientIds.has(client._id)),
    }
  }, [openQuotesOnly, scoped])
  const portfolio = useMemo(() => {
    const built = buildPortfolio(view === 'analytical' ? analyticalRecords : scoped)
    if (built.length > 0 || canViewClients) return built
    return portfolioFromProjects(scoped.projects)
  }, [analyticalRecords, canViewClients, scoped, view])
  const stats = useMemo(() => portfolioStats(portfolio), [portfolio])
  const locationBars = useMemo(() => clientsByLocation(portfolio), [portfolio])
  const profitCost = useMemo(
    () => (canPipeline ? profitCostAnalysis(analyticalRecords.projects) : null),
    [analyticalRecords.projects, canPipeline],
  )
  const workLabel =
    WORK_CATALOG.find((option) => option.id === workCategory)?.label ?? 'All work'
  const workMix = useMemo(
    () =>
      workDistribution({
        quotes: analyticalRecords.quotes,
        projects: analyticalRecords.projects,
        workType: workCategory,
      }),
    [analyticalRecords, workCategory],
  )

  const portfolioKpis = useMemo(
    () => [
      {
        id: 'clients',
        label: 'Clients',
        value: stats.total,
        hint: workCategory === 'all' ? 'Clients in portfolio' : `${workLabel} clients`,
        icon: <Users className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'on-track',
        label: 'On Track',
        value: stats.onTrack,
        hint: `${stats.onTrackPct}% of total`,
        icon: <CheckCircle2 className="size-5" />,
        tone: 'success' as const,
      },
      {
        id: 'attention',
        label: 'Attention',
        value: stats.attention,
        hint: `${stats.attentionPct}% of total`,
        icon: <AlertTriangle className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'at-risk',
        label: 'At Risk',
        value: stats.atRisk,
        hint: `${stats.atRiskPct}% of total`,
        icon: <TriangleAlert className="size-5" />,
        tone: 'danger' as const,
      },
    ],
    [stats, workCategory, workLabel],
  )

  useEffect(() => {
    if (!canAnalytical && view !== 'grid') setView('grid')
  }, [canAnalytical, view])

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
        <TableName
          name={item.name}
          description={
            item.projectNumber
              ? `${item.projectNumber} · ${item.typeLabel}`
              : item.quoteOnly
                ? `${item.typeLabel} quote`
                : item.typeLabel
          }
        />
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
    createdAtColumn<PortfolioItem>(),
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Command Center')]}
        icon={<LayoutDashboard className="size-5" />}
        title="Command Center"
        description={
          ready
            ? `Portfolio overview for ${organization?.name ?? 'your workspace'}${
                user?.firstName ? ` · ${user.firstName}` : ''
              }`
            : 'Loading portfolio…'
        }
        onRefresh={() => setReloadKey((value) => value + 1)}
        refreshing={loading}
        actions={
          <div className="!flex-none flex w-max max-w-none flex-nowrap items-center justify-end gap-2 overflow-x-auto pb-0.5">
            <Select
              id="command-work-type"
              aria-label="Work type"
              leadingIcon={<HardHat className="size-4" />}
              size="sm"
              className="w-[11rem] shrink-0"
              value={workCategory}
              onChange={(event) => {
                const next = event.target.value
                setWorkCategory(isWorkCategory(next) ? next : 'all')
              }}
            >
              <option value="all">All work</option>
              {WORK_CATALOG.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
            {locations.length > 0 ? (
              <Select
                id="command-branch"
                aria-label="Branch"
                leadingIcon={<MapPin className="size-4" />}
                size="sm"
                className="w-[10.25rem] shrink-0"
                value={branchFilter}
                onChange={(event) => setBranchFilter(event.target.value)}
              >
                <option value="">All branches</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </Select>
            ) : null}
            {canAnalytical ? (
              <div className="shrink-0">
                <SegmentedControl
                  value={view}
                  onChange={(id) => setView(id as ViewMode)}
                  items={[
                    { id: 'grid', label: 'Grid' },
                    { id: 'analytical', label: 'Analytical' },
                    { id: 'locations', label: 'Location summary' },
                  ]}
                />
              </div>
            ) : null}
          </div>
        }
      />

      {error ? <AlertBanner message={error} /> : null}

      <PageKpis
        loading={view === 'locations' ? scorecardsLoading : !ready}
        items={view === 'locations' ? locationKpis : portfolioKpis}
        perRow={view === 'locations' ? 4 : undefined}
        skeletonCount={
          view === 'locations' ? (canPipeline ? 8 : 4) : undefined
        }
      />

      {!ready ? (
        <PanelSkeleton lines={8} />
      ) : (
        <div className="cultivate-reveal">
          {view === 'grid' ? (
        <GridView
          items={portfolio}
          selected={selected}
          workLabel={workCategory === 'all' ? undefined : workLabel}
          showClientsLink={canViewClients}
          onSelect={setSelectedId}
          onOpenClient={(id) => navigate(`/app/clients/${id}`)}
          onOpenProject={(id) => navigate(`/app/projects/${id}`)}
        />
      ) : view === 'analytical' ? (
        <AnalyticalView
          stats={stats}
          items={portfolio}
          workLabel={workCategory === 'all' ? undefined : workLabel}
          workMix={workMix}
          locationBars={locationBars}
          profitCost={profitCost}
          showProjectsLink={canViewProjects}
          columns={recentColumns}
          onRowClick={(item) => navigate(`/app/clients/${item.id}`)}
        />
      ) : (
        <LocationScorecardsSection
          data={scorecards}
          loading={scorecardsLoading}
          showFinancials={canPipeline}
          totalsLabel={locationTotalsLabel}
          title="Location summary"
          exportable
          periodFrom={scorecardFrom || undefined}
          periodTo={scorecardTo || undefined}
          cashFrom={scorecardFrom}
          cashTo={scorecardTo}
          onCashFrom={setScorecardFrom}
          onCashTo={setScorecardTo}
          canOpenFinance={canViewFinance}
          canOpenProjects={canOpenProjects}
        />
          )}
        </div>
      )}
    </Stack>
  )
}

function AlertBanner({ message }: { message: string }) {
  return <Alert variant="error">{message}</Alert>
}

function GridView({
  items,
  selected,
  workLabel,
  showClientsLink,
  onSelect,
  onOpenClient,
  onOpenProject,
}: {
  items: PortfolioItem[]
  selected: PortfolioItem | null
  workLabel?: string
  showClientsLink: boolean
  onSelect: (id: string) => void
  onOpenClient: (id: string) => void
  onOpenProject: (id: string) => void
}) {
  return (
    <Stack className="gap-5">
      {items.length === 0 ? (
        <SectionCard
          icon={<LayoutDashboard />}
          title="Portfolio grid"
          description={
            workLabel ? `No ${workLabel.toLowerCase()} work in the portfolio.` : 'No clients in the portfolio yet.'
          }
        >
          <EmptyState compact className="px-0 py-2">
            {workLabel
              ? `Quotes, contracts, and projects tagged ${workLabel.toLowerCase()} show up here.`
              : 'Add clients and start projects from signed contracts to populate the command center.'}
          </EmptyState>
          {showClientsLink ? (
            <div className="mt-4">
              <Link
                to="/app/clients"
                className="inline-flex rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white"
              >
                Go to clients
              </Link>
            </div>
          ) : null}
        </SectionCard>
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
                className={cn(
                  'cultivate-glass rounded-2xl p-2.5 text-left transition',
                  active
                    ? 'border-forest-600 bg-forest-100/80 shadow-[0_12px_28px_rgba(36,80,34,0.22)] dark:bg-forest-500/20'
                    : 'hover:border-forest-400/40',
                )}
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
                <TrimmedDescription
                  text={item.projectTitle || item.projectNumber || item.name}
                  className="mt-1.5 text-left text-xs font-semibold text-ink"
                />
                <div className="mt-2">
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
  const currentStage = selected.services.find((stage) => stage.status === 'in_progress')
  const meta = HEALTH_META[selected.health]

  return (
    <div className="cultivate-glass overflow-hidden rounded-[22px]">
      <div className="grid w-full min-w-0 grid-cols-1 gap-0 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="border-b border-line p-4 lg:border-r lg:border-b-0 dark:border-white/10">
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
              <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted">
                <MapPin className="size-3.5 shrink-0" />
                <span className="min-w-0">{selected.locationName}</span>
                {selected.projectNumber ? (
                  <span className="whitespace-nowrap text-muted/70">· {selected.projectNumber}</span>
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

          <div className="grid w-full min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)] md:items-end">
            <div>
              <div className="text-xs font-semibold tracking-wide text-muted uppercase">
                {selected.quoteOnly ? 'Quote' : 'Project Progress'}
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

          <div className="border-t border-line pt-4 dark:border-white/10">
            {selected.services.length > 0 ? (
              <PhaseStepper steps={stageStepperSteps(selected.services)} />
            ) : (
              <p className="cultivate-glass-soft rounded-2xl border-dashed px-4 py-5 text-sm text-muted">
                {selected.projectId
                  ? 'No services on this project yet.'
                  : selected.quoteOnly
                    ? `This ${selected.typeLabel} work is still a quote. No project has been started.`
                    : 'No project yet.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function percentLabel(value: number) {
  return `${value.toFixed(1)}%`
}

function shareWidth(value: number, scale: number) {
  if (scale <= 0 || value <= 0) return 0
  return Math.min(100, (value / scale) * 100)
}

function CostMeter({
  label,
  hint,
  amount,
  width,
  barClass,
  marker,
}: {
  label: string
  hint?: string
  amount: string
  width: number
  barClass: string
  marker?: boolean
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{label}</p>
          {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        </div>
        <p className="shrink-0 text-sm font-bold text-ink tabular-nums">{amount}</p>
      </div>
      <div className="relative mt-2 h-2.5">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-stone-200/90 dark:bg-white/10">
          <div className={cn('h-full rounded-full', barClass)} style={{ width: `${width}%` }} />
        </div>
        {marker && width > 0 ? (
          <span
            aria-hidden
            className="absolute top-1/2 z-10 h-4 w-px -translate-y-1/2 bg-ink"
            style={{ left: `${width}%` }}
          />
        ) : null}
      </div>
    </div>
  )
}

function ProfitCostCard({
  analysis,
  workLabel,
}: {
  analysis: ProfitCostAnalysis
  workLabel?: string
}) {
  const scale = Math.max(analysis.revenue, analysis.expectedCost, analysis.actualCost)
  const marginPct = analysis.revenue !== 0 ? (analysis.expectedProfit / analysis.revenue) * 100 : null
  const onCostPct =
    analysis.expectedCost !== 0 ? (analysis.expectedProfit / analysis.expectedCost) * 100 : null
  const actualShare =
    analysis.expectedCost > 0 ? (analysis.actualCost / analysis.expectedCost) * 100 : null
  const profitTone = (value: number) =>
    value < 0 ? 'text-danger' : 'text-green-600 dark:text-green-400'

  return (
    <SectionCard bodyClassName="px-5 py-4">
      {analysis.projectCount === 0 ? (
        <>
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 text-forest-600 dark:text-forest-300 [&_svg]:size-5">
              <ChartColumn />
            </span>
            <h2 className="min-w-0 text-lg leading-none font-bold text-ink">Profit & cost analysis</h2>
          </div>
          <p className="mt-1 pl-7 text-sm text-muted">
            {workLabel
              ? `${workLabel} projects still open`
              : 'Expected vs actual across active projects'}
          </p>
          <EmptyState compact className="px-0 py-6">
            {workLabel
              ? `No open ${workLabel.toLowerCase()} projects with a quote.`
              : 'No open projects with a quote yet.'}
          </EmptyState>
        </>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-[minmax(0,1.25fr)_minmax(9.5rem,0.85fr)]">
          <div>
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 text-forest-600 dark:text-forest-300 [&_svg]:size-5">
                <ChartColumn />
              </span>
              <h2 className="min-w-0 text-lg leading-none font-bold text-ink">Profit & cost analysis</h2>
            </div>
            <p className="mt-1 pl-7 text-sm text-muted">
              {workLabel
                ? `${workLabel} projects still open`
                : 'Expected vs actual across active projects'}
            </p>
            <div className="mt-4 space-y-4">
              <CostMeter
                label="Revenue"
                amount={money(analysis.revenue)}
                width={shareWidth(analysis.revenue, scale)}
                barClass="bg-green-500"
              />
              <CostMeter
                label="Expected cost"
                amount={money(analysis.expectedCost)}
                width={shareWidth(analysis.expectedCost, scale)}
                barClass="bg-sky-500"
              />
              <CostMeter
                label="Actual cost so far"
                hint={actualShare === null ? undefined : `${percentLabel(actualShare)} of expected`}
                amount={money(analysis.actualCost)}
                width={shareWidth(analysis.actualCost, scale)}
                barClass="bg-emerald-400"
                marker
              />
            </div>
            <p className="mt-4 text-xs text-muted">Actual profit is final when the project closes.</p>
          </div>
          <div className="space-y-6 sm:pt-0.5">
            <div>
              <p className="text-sm font-semibold text-ink">Expected profit</p>
              <p className={cn('mt-1 text-2xl font-bold tracking-tight tabular-nums', profitTone(analysis.expectedProfit))}>
                {money(analysis.expectedProfit)}
              </p>
              {marginPct !== null || onCostPct !== null ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {marginPct !== null ? (
                    <span className="rounded-full bg-forest-100 px-2 py-0.5 text-[11px] font-semibold text-forest-800 dark:bg-forest-500/15 dark:text-forest-200">
                      {percentLabel(marginPct)} margin
                    </span>
                  ) : null}
                  {onCostPct !== null ? (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-200">
                      {percentLabel(onCostPct)} on cost
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-sm font-semibold text-ink">
                Profit so far
                <Tooltip content="Only projects where every staged service has an actual cost. A partial actual is not counted as profit." />
              </p>
              {analysis.profitSoFar === null ? (
                <p className="mt-1 text-lg font-semibold text-muted">Not available yet</p>
              ) : (
                <p className={cn('mt-1 text-2xl font-bold tracking-tight tabular-nums', profitTone(analysis.profitSoFar))}>
                  {money(analysis.profitSoFar)}
                </p>
              )}
              <p className="mt-1 text-xs text-muted">
                {analysis.profitSoFar === null
                  ? 'Every staged service needs an actual cost first.'
                  : 'On costs recorded so far'}
              </p>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  )
}

function AnalyticalView({
  stats,
  items,
  workLabel,
  workMix,
  locationBars,
  profitCost,
  showProjectsLink,
  columns,
  onRowClick,
}: {
  stats: ReturnType<typeof portfolioStats>
  items: PortfolioItem[]
  workLabel?: string
  workMix: ReturnType<typeof workDistribution>
  locationBars: Array<{ id: string; label: string; value: number }>
  profitCost: ProfitCostAnalysis | null
  showProjectsLink: boolean
  columns: Array<DataTableColumn<PortfolioItem>>
  onRowClick: (item: PortfolioItem) => void
}) {
  const mapMarkers: MapMarker[] = items
    .filter((item) => item.coordinates)
    .map((item) => ({
      id: item.id,
      lat: item.coordinates!.lat,
      lng: item.coordinates!.lng,
      tone: HEALTH_META[item.health].tone,
      popup: (
        <div className="min-w-44">
          <strong className="block text-sm text-ink">{item.name}</strong>
          <span className="block text-xs text-muted">{item.address}</span>
          <span className="mt-1 block text-xs text-muted">
            {HEALTH_META[item.health].label}
            {item.quoteOnly ? ' · Quote' : item.projectNumber ? ` · ${item.projectNumber}` : ''}
          </span>
        </div>
      ),
    }))
  const unmappedCount = items.length - mapMarkers.length

  return (
    <Stack className="gap-5">
      <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard
          icon={<PieChart />}
          title="Status distribution"
          description={
            workLabel ? `${workLabel} clients by health` : 'Portfolio health from live CRM data'
          }
        >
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
            emptyMessage={workLabel ? `No ${workLabel.toLowerCase()} clients` : 'No clients yet'}
          />
        </SectionCard>

        <SectionCard
          icon={<Layers />}
          title="Project types"
          description={
            workLabel ? `${workLabel} jobs by project type` : 'Subtypes, plus work types that have none.'
          }
          info="A job with two subtypes counts in both."
        >
          <DonutChart
            slices={workMix.slices}
            centerLabel="Jobs"
            centerValue={workMix.jobs}
            emptyMessage="No jobs in this view"
          />
        </SectionCard>

        {profitCost ? (
          <ProfitCostCard analysis={profitCost} workLabel={workLabel} />
        ) : null}

        <SectionCard icon={<MapPin />} title="Clients by location" description="Distribution across operating locations">
          <BarChart
            items={locationBars.map((item) => ({
              id: item.id,
              label: item.label,
              value: item.value,
              tone: 'forest',
            }))}
            emptyMessage="No location data yet"
          />
        </SectionCard>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <SectionCard
          icon={<Map />}
          title="Project locations"
          description={
            unmappedCount > 0
              ? `${mapMarkers.length} mapped · ${unmappedCount} without a pin`
              : 'Every client site, coloured by health'
          }
          actions={
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <MapPin className="size-4" />
              {mapMarkers.length} pinned
            </span>
          }
          bodyClassName="p-3"
        >
          <Suspense
            fallback={
              <div className="h-full min-h-72 animate-pulse rounded-[18px] bg-cream-200/50 dark:bg-white/5" />
            }
          >
            <MarkerMap
              markers={mapMarkers}
              emptyMessage="No client addresses are pinned yet. Add a map location on a client to see it here."
            />
          </Suspense>
        </SectionCard>

        <SectionCard
          icon={<FolderKanban />}
          title="Recent portfolio"
          description="Progress comes from each client’s active project stages"
          actions={
            showProjectsLink ? (
            <Link
              to="/app/projects"
              className="text-sm font-semibold text-forest-700 hover:underline dark:text-gold-300"
            >
              View all projects →
            </Link>
            ) : null
          }
          bodyClassName="pt-3"
        >
          <DataTable
            columns={columns}
            data={items.slice(0, 5)}
            getRowId={(item) => item.id}
            emptyMessage="No clients in the portfolio yet."
            onRowClick={onRowClick}
          />
        </SectionCard>
      </div>
    </Stack>
  )
}
