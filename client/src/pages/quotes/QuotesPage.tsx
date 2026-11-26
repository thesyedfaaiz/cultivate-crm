import { useMemo } from 'react'
import { CheckCircle2, FileText, Plus, Send, Timer } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  PageHeader,
  PageKpis,
  Stack,
  TableName,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatWorkLabel } from '../../lib/workCatalog'
import { quotesService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import {
  money,
  QUOTE_STATUS_OPTIONS,
  quoteClientName,
  quoteProfitOnCostPercent,
  type QuoteRecord,
} from '../../types/quote'

function statusVariant(status: QuoteRecord['status']) {
  switch (status) {
    case 'sent':
    case 'accepted':
      return 'success' as const
    case 'pending_approval':
      return 'warning' as const
    case 'declined':
    case 'expired':
      return 'danger' as const
    case 'approved':
      return 'forest' as const
    default:
      return 'muted' as const
  }
}

export function QuotesPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canView = hasPermission('quotes.view')
  const canCreate = hasPermission('quotes.create')
  const quotes = usePagedList<QuoteRecord>({
    enabled: canView,
    load: (paging) => quotesService.list(paging),
  })

  const kpis = useMemo(() => {
    const draft = quotes.counts.draft ?? 0
    const inFlight =
      (quotes.counts.pending_approval ?? 0) +
      (quotes.counts.approved ?? 0) +
      (quotes.counts.sent ?? 0)
    const accepted = quotes.counts.accepted ?? 0
    return [
      {
        id: 'total',
        label: 'Total quotes',
        value: quotes.total,
        icon: <FileText className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'draft',
        label: 'Draft',
        value: draft,
        icon: <Timer className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'inflight',
        label: 'In process',
        value: inFlight,
        icon: <Send className="size-5" />,
        tone: 'blue' as const,
      },
      {
        id: 'accepted',
        label: 'Accepted',
        value: accepted,
        icon: <CheckCircle2 className="size-5" />,
        tone: 'gold' as const,
      },
    ]
  }, [quotes.counts, quotes.total])

  const columns: Array<DataTableColumn<QuoteRecord>> = [
    {
      id: 'number',
      header: 'Quote',
      className: 'w-[26%]',
      cell: (quote) => <TableName name={quote.quoteNumber} description={quote.title} />,
    },
    {
      id: 'client',
      header: 'Client',
      className: 'w-[18%]',
      cell: (quote) => (
        <TrimmedDescription className="mt-0 text-ink" text={quoteClientName(quote)} />
      ),
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-[16%]',
      cell: (quote) => (
        <TrimmedDescription
          className="mt-0"
          text={formatWorkLabel(quote.workType, quote.projectTypes)}
        />
      ),
    },
    {
      id: 'total',
      header: 'Total',
      cell: (quote) => money(quote.grandTotal),
      className: 'w-24 whitespace-nowrap',
    },
    {
      id: 'margin',
      header: 'Profit%',
      cell: (quote) => (
        <span className={quote.needsApproval ? 'text-amber-700 dark:text-amber-300' : undefined}>
          {quoteProfitOnCostPercent(quote).toFixed(1)}%
        </span>
      ),
      className: 'w-20 whitespace-nowrap',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (quote) => (
        <Badge variant={statusVariant(quote.status)}>
          {QUOTE_STATUS_OPTIONS.find((item) => item.value === quote.status)?.label ?? quote.status}
        </Badge>
      ),
      className: 'w-32',
    },
    {
      ...createdAtColumn<QuoteRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  if (!canView) {
    return (
      <PageHeader title="Quotes" description="You do not have permission to view quotes." />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.quotes]}
        icon={<FileText className="size-5" />}
        title="Quotes"
        description="Price work for a client, then export a client-facing PDF."
        onRefresh={() => quotes.reload()}
        refreshing={quotes.loading}
        actions={
          canCreate ? (
            <Button type="button" onClick={() => navigate('/app/quotes/new')}>
              <Plus className="size-4" />
              New quote
            </Button>
          ) : null
        }
      />

      <PageKpis loading={quotes.initialLoading} items={kpis} />

      {quotes.error ? <Alert variant="error">{quotes.error}</Alert> : null}

      <DataTable
        columns={columns}
        data={quotes.items}
        loading={quotes.loading}
        pagination={quotes.pagination}
        getRowId={(quote) => quote._id}
        emptyIcon={<FileText className="size-5" />}
        emptyMessage="No quotes yet. Create one from a client or start a blank quote."
        onRowClick={(quote) => navigate(`/app/quotes/${quote._id}`)}
      />
    </Stack>
  )
}
