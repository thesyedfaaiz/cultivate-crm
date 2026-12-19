import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  Download,
  HardHat,
  Landmark,
  Search,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  PageHeader,
  PageKpis,
  SegmentedControl,
  Select,
  Stack,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { PaymentMethodPill } from '../../components/payments/PaymentMethodPill'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/formatDate'
import {
  financeKindApiParam,
  financeSourceAfterFlowChange,
  financeSourceDisabled,
  type FinanceFlowFilter,
  type FinanceSourceFilter,
} from '../../lib/financeFilters'
import { clientsService, financeService, projectsService } from '../../services'
import { collectPages } from '../../services/pagination'
import type { ClientRecord } from '../../types/client'
import type { ProjectRecord } from '../../types/project'
import { projectClientName } from '../../types/project'
import { useAuthStore } from '../../store/authStore'
import { money } from '../../types/contract'
import {
  financeFlowLabel,
  financeKindLabel,
  type FinanceLedgerKind,
  type FinanceLedgerRow,
  type FinanceSummary,
} from '../../types/finance'

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function monthStartIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function csvEscape(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function ledgerToCsv(rows: FinanceLedgerRow[]) {
  const header = [
    'Date',
    'Type',
    'Direction',
    'Counterparty',
    'Amount',
    'Method',
    'Office',
    'Project',
    'Detail',
    'Recorded by',
  ]
  const lines = rows.map((row) =>
    [
      row.paidAt.slice(0, 10),
      financeKindLabel(row.kind),
      financeFlowLabel(row.flow),
      row.counterpartyLabel,
      row.amount.toFixed(2),
      row.method ?? '',
      row.locationName ?? '',
      row.projectLabel ?? '',
      row.detail ?? '',
      row.recordedByName ?? '',
    ]
      .map(csvEscape)
      .join(','),
  )
  return [header.join(','), ...lines].join('\n')
}

function kindBadgeVariant(kind: FinanceLedgerRow['kind']) {
  if (kind === 'client_in') return 'success' as const
  if (kind === 'partner_out') return 'warning' as const
  return 'orange' as const
}

function projectClientId(project: ProjectRecord) {
  return typeof project.clientId === 'string' ? project.clientId : project.clientId._id
}

function financeProjectLabel(project: ProjectRecord) {
  const client = projectClientName(project)
  return client !== '—'
    ? `${project.projectNumber} — ${project.title} (${client})`
    : `${project.projectNumber} — ${project.title}`
}

function kindIcon(kind: FinanceLedgerKind) {
  const className = 'size-3.5 shrink-0 opacity-90'
  if (kind === 'client_in') return <Users className={className} aria-hidden />
  if (kind === 'partner_out') return <HardHat className={className} aria-hidden />
  return <Truck className={className} aria-hidden />
}

export function FinancePage() {
  const navigate = useNavigate()
  const locations = useAuthStore((state) => state.locations)
  const [from, setFrom] = useState(monthStartIso)
  const [to, setTo] = useState(todayIso)
  const [locationId, setLocationId] = useState('')
  const [clientId, setClientId] = useState('')
  const [projectId, setProjectId] = useState('')
  const [clients, setClients] = useState<ClientRecord[]>([])
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [filterOptionsError, setFilterOptionsError] = useState('')
  const [flowFilter, setFlowFilter] = useState<FinanceFlowFilter>('all')
  const [sourceFilter, setSourceFilter] = useState<FinanceSourceFilter>('all')
  const [search, setSearch] = useState('')
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryError, setSummaryError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  const filters = useMemo(
    () => ({
      from,
      to,
      locationId: locationId || undefined,
      clientId: clientId || undefined,
      projectId: projectId || undefined,
      kind: financeKindApiParam(flowFilter, sourceFilter),
      q: search.trim() || undefined,
    }),
    [from, to, locationId, clientId, projectId, flowFilter, sourceFilter, search],
  )

  useEffect(() => {
    let cancelled = false
    setFilterOptionsError('')
    void Promise.all([
      collectPages((paging) => clientsService.list(paging)),
      collectPages((paging) => projectsService.list(paging)),
    ])
      .then(([clientRows, projectRows]) => {
        if (cancelled) return
        setClients(clientRows)
        setProjects(projectRows)
      })
      .catch((err) => {
        if (!cancelled) setFilterOptionsError(getErrorMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const projectOptions = useMemo(() => {
    if (!clientId) return projects
    return projects.filter((project) => projectClientId(project) === clientId)
  }, [projects, clientId])

  function onClientFilterChange(nextClientId: string) {
    setClientId(nextClientId)
    if (nextClientId && projectId) {
      const project = projects.find((row) => row._id === projectId)
      if (project && projectClientId(project) !== nextClientId) setProjectId('')
    }
  }

  const flowSegments = useMemo(
    () => [
      { id: 'all', label: 'All', icon: <ArrowRightLeft className="size-3.5" aria-hidden /> },
      { id: 'in', label: 'Cash in', icon: <ArrowDownLeft className="size-3.5" aria-hidden /> },
      { id: 'out', label: 'Cash out', icon: <ArrowUpRight className="size-3.5" aria-hidden /> },
    ],
    [],
  )

  const sourceSegments = useMemo(
    () =>
      (
        [
          { id: 'all', label: 'All sources' },
          { id: 'client_in', label: 'Clients' },
          { id: 'partner_out', label: 'Partners' },
          { id: 'vendor_out', label: 'Vendors' },
        ] as const
      ).map((item) => {
        const id = item.id as FinanceSourceFilter
        const disabled = financeSourceDisabled(id, flowFilter)
        return {
          id: item.id,
          label: item.label,
          icon:
            id === 'client_in' ? (
              <Users className="size-3.5" aria-hidden />
            ) : id === 'partner_out' ? (
              <HardHat className="size-3.5" aria-hidden />
            ) : id === 'vendor_out' ? (
              <Truck className="size-3.5" aria-hidden />
            ) : (
              <ArrowRightLeft className="size-3.5" aria-hidden />
            ),
          disabled,
          disabledReason:
            disabled && flowFilter === 'in'
              ? 'Only client receipts are cash in.'
              : disabled && flowFilter === 'out'
                ? 'Client receipts are cash in, not out.'
                : undefined,
        }
      }),
    [flowFilter],
  )

  function onFlowChange(next: string) {
    const flow = next as FinanceFlowFilter
    setFlowFilter(flow)
    setSourceFilter((current) => financeSourceAfterFlowChange(flow, current))
  }

  const ledger = usePagedList<FinanceLedgerRow>({
    filters,
    load: (paging) => financeService.ledger({ ...filters, ...paging }),
  })

  useEffect(() => {
    let cancelled = false
    setSummaryLoading(true)
    setSummaryError('')
    void financeService
      .summary(filters)
      .then((next) => {
        if (!cancelled) setSummary(next)
      })
      .catch((err) => {
        if (!cancelled) {
          setSummaryError(getErrorMessage(err))
          setSummary(null)
        }
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [filters])

  const kpis = useMemo(() => {
    const cash = summary?.cash
    return [
      {
        id: 'in',
        label: 'Cash in',
        value: cash ? money(cash.cashIn) : '—',
        icon: <ArrowDownLeft className="size-5" />,
        tone: 'success' as const,
      },
      {
        id: 'out',
        label: 'Cash out',
        value: cash ? money(cash.cashOut) : '—',
        icon: <ArrowUpRight className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'net',
        label: 'Net cash',
        value: cash ? money(cash.netCash) : '—',
        icon: <Wallet className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'movements',
        label: 'Movements',
        value: cash?.movementCount ?? '—',
        icon: <Landmark className="size-5" />,
        tone: 'blue' as const,
      },
    ]
  }, [summary])

  const columns: Array<DataTableColumn<FinanceLedgerRow>> = [
    {
      id: 'date',
      header: 'Date',
      className: 'w-[6.75rem] whitespace-nowrap',
      cell: (row) => <span className="text-sm text-ink">{formatDate(row.paidAt)}</span>,
    },
    {
      id: 'kind',
      header: 'Type',
      className: 'w-[11.25rem] min-w-[11.25rem] whitespace-nowrap',
      noClip: true,
      cell: (row) => (
        <Badge variant={kindBadgeVariant(row.kind)}>
          {kindIcon(row.kind)}
          {financeKindLabel(row.kind)}
        </Badge>
      ),
    },
    {
      id: 'counterparty',
      header: 'Counterparty',
      className: 'w-[11rem] max-w-[11rem]',
      cell: (row) => <TrimmedDescription className="mt-0 text-ink" text={row.counterpartyLabel} />,
    },
    {
      id: 'amount',
      header: 'Amount',
      headerClassName: 'text-right',
      className: 'w-[6.25rem] whitespace-nowrap text-right tabular-nums',
      cell: (row) => (
        <span
          className={
            row.flow === 'in'
              ? 'font-semibold text-forest-700 dark:text-forest-300'
              : 'font-semibold text-ink'
          }
        >
          {row.flow === 'in' ? '+' : '−'}
          {money(row.amount)}
        </span>
      ),
    },
    {
      id: 'method',
      header: 'Method',
      className: 'w-[9.75rem]',
      noClip: true,
      cell: (row) => (row.method ? <PaymentMethodPill method={row.method} /> : '—'),
    },
    {
      id: 'office',
      header: 'Office',
      className: 'w-[9.5rem]',
      cell: (row) => (
        <TrimmedDescription className="mt-0" text={row.locationName || '—'} />
      ),
    },
    {
      id: 'context',
      header: 'Project / note',
      cell: (row) => (
        <TrimmedDescription
          className="mt-0"
          text={row.projectLabel?.trim() || row.detail?.trim() || '—'}
        />
      ),
    },
  ]

  function openRow(row: FinanceLedgerRow) {
    if (row.projectId) {
      navigate(`/app/projects/${row.projectId}?tab=payments`)
      return
    }
    if (row.vendorId) {
      navigate(`/app/vendors/${row.vendorId}`)
      return
    }
    if (row.clientId) {
      navigate(`/app/clients/${row.clientId}`)
    }
  }

  async function exportCsv() {
    setExporting(true)
    setExportError('')
    try {
      const rows = await collectPages((paging) => financeService.ledger({ ...filters, ...paging }))
      const blob = new Blob([ledgerToCsv(rows)], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `finance-ledger-${from}-to-${to}.csv`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(getErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Finance')]}
        icon={<Wallet className="size-5" />}
        title="Finance"
        description="Cash recorded in Cultivate — client receipts, partner payouts, and vendor payments."
        onRefresh={() => {
          ledger.reload()
          void financeService.summary(filters).then(setSummary).catch(() => setSummary(null))
        }}
        refreshing={ledger.loading || summaryLoading}
        actions={
          <Button type="button" variant="secondary" disabled={exporting} onClick={() => void exportCsv()}>
            <Download className="size-4" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
        }
      />

      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Field label="From" htmlFor="finance-from">
            <Input id="finance-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To" htmlFor="finance-to">
            <Input id="finance-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="Office" htmlFor="finance-office">
            <Select id="finance-office" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              <option value="">All offices</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Client" htmlFor="finance-client">
            <Select
              id="finance-client"
              value={clientId}
              onChange={(e) => onClientFilterChange(e.target.value)}
            >
              <option value="">All clients</option>
              {clients.map((client) => (
                <option key={client._id} value={client._id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Project" htmlFor="finance-project">
            <Select
              id="finance-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">All projects</option>
              {projectOptions.map((project) => (
                <option key={project._id} value={project._id}>
                  {financeProjectLabel(project)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Search" htmlFor="finance-search" className="sm:col-span-2 lg:col-span-3 xl:col-span-1">
            <Input
              id="finance-search"
              leadingIcon={<Search className="size-4" />}
              value={search}
              placeholder="Name, note…"
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end xl:flex-nowrap xl:gap-6">
          <Field label="Direction" htmlFor="finance-flow">
            <SegmentedControl
              size="sm"
              items={flowSegments}
              value={flowFilter}
              onChange={onFlowChange}
            />
          </Field>
          <Field label="Source" htmlFor="finance-source">
            <SegmentedControl
              size="sm"
              items={sourceSegments}
              value={sourceFilter}
              onChange={(id) => setSourceFilter(id as FinanceSourceFilter)}
            />
          </Field>
        </div>
      </div>

      {filterOptionsError || summaryError || ledger.error || exportError ? (
        <Alert variant="error">
          {filterOptionsError || summaryError || ledger.error || exportError}
        </Alert>
      ) : null}

      <PageKpis loading={summaryLoading && !summary} items={kpis} />

      <DataTable
        columns={columns}
        data={ledger.items}
        getRowId={(row) => `${row.source}-${row._id}`}
        loading={ledger.loading}
        pagination={ledger.pagination}
        onRowClick={openRow}
        emptyIcon={<Wallet className="size-5" />}
        emptyMessage="No cash movements match these filters."
      />
    </Stack>
  )
}