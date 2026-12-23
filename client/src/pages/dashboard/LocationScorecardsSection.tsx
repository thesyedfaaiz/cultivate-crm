import { useMemo, useState } from 'react'
import { Building2, FileDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Button,
  DataTable,
  Field,
  Input,
  SectionCard,
  TrimmedDescription,
  type DataTableColumn,
} from '../../components/ui'
import { downloadCsvFile, locationScorecardsToCsv } from '../../lib/locationScorecardsCsv'
import { money } from '../../types/contract'
import type { LocationScorecardRow, LocationScorecardsResponse } from '../../types/reports'

function financeDrillHref(locationId: string, from?: string, to?: string) {
  const params = new URLSearchParams()
  params.set('locationId', locationId)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return `/app/finance?${params.toString()}`
}

function countCell(value: number) {
  return <span className="tabular-nums text-ink">{value}</span>
}

function moneyCell(value: number | undefined) {
  if (value === undefined) return '—'
  return <span className="tabular-nums text-ink">{money(value)}</span>
}

export function LocationScorecardsSection({
  data,
  loading,
  showFinancials,
  totalsLabel = 'Company total',
  title = 'Location scorecards',
  exportable = false,
  periodFrom,
  periodTo,
  cashFrom,
  cashTo,
  onCashFrom,
  onCashTo,
  canOpenFinance,
  canOpenProjects,
}: {
  data: LocationScorecardsResponse | null
  loading: boolean
  showFinancials: boolean
  totalsLabel?: string
  title?: string
  exportable?: boolean
  periodFrom?: string
  periodTo?: string
  cashFrom: string
  cashTo: string
  onCashFrom: (value: string) => void
  onCashTo: (value: string) => void
  canOpenFinance: boolean
  canOpenProjects: boolean
  singleBranch?: boolean
}) {
  const [exporting, setExporting] = useState(false)
  const receivedHint =
    data?.period?.from || data?.period?.to
      ? 'Received column uses the dates above; other money columns are all-time.'
      : showFinancials
        ? 'Optional dates filter the received column only.'
        : undefined

  const branchRows = useMemo(() => data?.locations ?? [], [data])

  const columns = useMemo(() => {
    const base: Array<DataTableColumn<LocationScorecardRow>> = [
      {
        id: 'branch',
        header: 'Branch',
        className: 'max-w-[8.5rem] w-[11%]',
        cell: (row) =>
          canOpenFinance ? (
            <Link
              to={financeDrillHref(row.locationId, periodFrom, periodTo)}
              className="block min-w-0 font-semibold text-forest-700 hover:underline dark:text-forest-300"
              title={row.code ? `${row.name} (${row.code})` : row.name}
            >
              <TrimmedDescription className="mt-0 text-sm" text={row.name} />
            </Link>
          ) : (
            <span title={row.code ? `${row.name} (${row.code})` : row.name}>
              <TrimmedDescription className="mt-0 text-sm font-semibold text-ink" text={row.name} />
            </span>
          ),
      },
      {
        id: 'active',
        header: 'Active projects',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => {
          if (canOpenProjects && row.activeProjects > 0) {
            const params = new URLSearchParams({ locationId: row.locationId })
            return (
              <Link
                to={`/app/projects?${params.toString()}`}
                className="text-sm font-semibold text-forest-700 tabular-nums hover:underline dark:text-forest-300"
              >
                {row.activeProjects}
              </Link>
            )
          }
          return countCell(row.activeProjects)
        },
      },
      {
        id: 'on_track',
        header: 'On track',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => countCell(row.onTrack),
      },
      {
        id: 'attention',
        header: 'Attention',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => countCell(row.attention),
      },
      {
        id: 'at_risk',
        header: 'At risk',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => countCell(row.atRisk),
      },
    ]

    if (!showFinancials) return base

    return [
      ...base,
      {
        id: 'contract_value',
        header: 'Contract value',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.contractValue),
      },
      {
        id: 'received',
        header: 'Received',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.received),
      },
      {
        id: 'outstanding',
        header: 'Outstanding',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.outstanding),
      },
      {
        id: 'open_revenue',
        header: 'Open revenue',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.openRevenue),
      },
      {
        id: 'expected_profit',
        header: 'Expected profit',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.expectedProfit),
      },
      {
        id: 'mrr',
        header: 'MRR',
        className: 'text-right whitespace-nowrap',
        headerClassName: 'text-right',
        cell: (row) => moneyCell(row.financials?.monthlyRecurringRevenue),
      },
    ]
  }, [canOpenFinance, canOpenProjects, periodFrom, periodTo, showFinancials])

  const canExport = exportable && Boolean(data?.locations.length)

  function exportCsv() {
    if (!data?.locations.length) return
    setExporting(true)
    try {
      const csv = locationScorecardsToCsv(data, { showFinancials, totalsLabel })
      const stamp = new Date().toISOString().slice(0, 10)
      const range =
        periodFrom || periodTo
          ? `-${[periodFrom, periodTo].filter(Boolean).join('_')}`
          : ''
      downloadCsvFile(`location-summary${range}-${stamp}.csv`, csv)
    } finally {
      setExporting(false)
    }
  }

  return (
    <SectionCard
      icon={<Building2 />}
      title={title}
      description={
        receivedHint ??
        (showFinancials
          ? 'Branch breakdown. Headline totals are in the KPI row above; export includes a totals row.'
          : 'Branch breakdown. Headline totals are in the KPI row above.')
      }
      actions={
        showFinancials || exportable ? (
          <div className="flex flex-wrap items-end justify-end gap-2">
            {showFinancials ? (
              <>
                <Field
                  label="Received from"
                  htmlFor="scorecard-cash-from"
                  size="xs"
                  className="w-[9.25rem] shrink-0"
                >
                  <Input
                    id="scorecard-cash-from"
                    type="date"
                    size="xs"
                    value={cashFrom}
                    onChange={(event) => onCashFrom(event.target.value)}
                    aria-label="Received from date"
                  />
                </Field>
                <Field label="To" htmlFor="scorecard-cash-to" size="xs" className="w-[9.25rem] shrink-0">
                  <Input
                    id="scorecard-cash-to"
                    type="date"
                    size="xs"
                    value={cashTo}
                    onChange={(event) => onCashTo(event.target.value)}
                    aria-label="Received to date"
                  />
                </Field>
              </>
            ) : null}
            {exportable ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canExport || loading || exporting}
                icon={<FileDown className="size-4" />}
                onClick={() => exportCsv()}
              >
                {exporting ? 'Exporting…' : 'Export CSV'}
              </Button>
            ) : null}
          </div>
        ) : null
      }
      bodyClassName="pt-1"
    >
      <DataTable
        columns={columns}
        data={branchRows}
        getRowId={(row) => row.locationId}
        loading={loading}
        fit
        emptyMessage="No branches configured yet. Add offices under Settings."
        className="min-w-0"
      />
    </SectionCard>
  )
}