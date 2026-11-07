import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  PageHeader,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  money,
  PROJECT_TYPE_OPTIONS,
  QUOTE_STATUS_OPTIONS,
  quoteClientName,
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
  const [quotes, setQuotes] = useState<QuoteRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: QuoteRecord[] }>('/quotes')
      setQuotes(data.data)
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const columns: Array<DataTableColumn<QuoteRecord>> = [
    {
      id: 'number',
      header: 'Quote',
      cell: (quote) => (
        <div>
          <strong>{quote.quoteNumber}</strong>
          <div className="text-sm text-muted">{quote.title}</div>
        </div>
      ),
    },
    {
      id: 'client',
      header: 'Client',
      cell: (quote) => quoteClientName(quote),
    },
    {
      id: 'type',
      header: 'Type',
      cell: (quote) =>
        PROJECT_TYPE_OPTIONS.find((item) => item.value === quote.projectType)?.label ??
        quote.projectType,
    },
    {
      id: 'total',
      header: 'Total',
      cell: (quote) => money(quote.grandTotal),
      className: 'w-28',
    },
    {
      id: 'margin',
      header: 'Margin',
      cell: (quote) => (
        <span className={quote.needsApproval ? 'text-amber-700 dark:text-amber-300' : undefined}>
          {Number(quote.averageMarginPercent || 0).toFixed(1)}%
        </span>
      ),
      className: 'w-24',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (quote) => (
        <Badge variant={statusVariant(quote.status)}>
          {QUOTE_STATUS_OPTIONS.find((item) => item.value === quote.status)?.label ?? quote.status}
        </Badge>
      ),
      className: 'w-36',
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
        title="Quotes"
        description="Build priced work against a client, then generate a clean client-facing PDF."
        actions={
          canCreate ? (
            <Button type="button" onClick={() => navigate('/app/quotes/new')}>
              <Plus className="size-4" />
              New quote
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={quotes}
        getRowId={(quote) => quote._id}
        loading={loading}
        emptyMessage="No quotes yet. Create one from a client or start a blank quote."
        onRowClick={(quote) => navigate(`/app/quotes/${quote._id}`)}
      />
    </Stack>
  )
}
