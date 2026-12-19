import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, FileText, Plus, Send, Timer, Trash2 } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  IconButton,
  PageHeader,
  PageKpis,
  Stack,
  TableName,
  Tooltip,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { getErrorMessage } from '../../lib/api'
import { formatWorkLabel } from '../../lib/workCatalog'
import { quotesService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import {
  money,
  quoteClientName,
  quoteProfitOnCostPercent,
  quoteStatusLabel,
  quoteStatusVariant,
  type QuoteRecord,
} from '../../types/quote'

function quoteCanRemove(quote: QuoteRecord) {
  return quote.status !== 'accepted'
}

export function QuotesPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canView = hasPermission('quotes.view')
  const canCreate = hasPermission('quotes.create')
  const canEdit = hasPermission('quotes.update')
  const [removeTarget, setRemoveTarget] = useState<QuoteRecord | null>(null)
  const [removing, setRemoving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const quotes = usePagedList<QuoteRecord>({
    enabled: canView,
    load: (paging) => quotesService.list(paging),
  })

  useEffect(() => {
    const state = location.state as { notice?: string } | null
    if (state?.notice) {
      setNotice(state.notice)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate])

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

  async function confirmRemove() {
    if (!removeTarget) return
    setRemoving(true)
    setActionError('')
    try {
      await quotesService.delete(removeTarget._id)
      const label = removeTarget.quoteNumber
      setRemoveTarget(null)
      setNotice(`${label} removed.`)
      quotes.reload()
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setRemoving(false)
    }
  }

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
    ...(canEdit
      ? [
          {
            id: 'margin',
            header: 'Profit%',
            cell: (quote: QuoteRecord) => {
              const label = `${quoteProfitOnCostPercent(quote).toFixed(1)}%`
              if (!quote.needsApproval) return label
              return (
                <Tooltip
                  content="Low margin or discount is over the limit, so this quote needs approval before it can be sent."
                  label="Needs approval"
                >
                  <span className="text-amber-700 dark:text-amber-300">{label}</span>
                </Tooltip>
              )
            },
            className: 'w-20 whitespace-nowrap',
          },
        ]
      : []),
    {
      id: 'status',
      header: 'Status',
      cell: (quote) => (
        <Badge variant={quoteStatusVariant(quote.status)}>{quoteStatusLabel(quote.status)}</Badge>
      ),
      className: 'w-32',
    },
    {
      ...createdAtColumn<QuoteRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
    ...(canEdit
      ? [
          {
            id: 'actions',
            header: '',
            className: 'w-12',
            cell: (quote: QuoteRecord) =>
              quoteCanRemove(quote) ? (
                <div className="flex justify-end" onClick={(event) => event.stopPropagation()}>
                  <IconButton
                    aria-label={`Remove ${quote.quoteNumber}`}
                    tone="danger"
                    onClick={() => {
                      setActionError('')
                      setRemoveTarget(quote)
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              ) : (
                <Tooltip content="Accepted quotes cannot be removed." label="Cannot remove">
                  <span className="inline-block size-8" aria-hidden />
                </Tooltip>
              ),
          },
        ]
      : []),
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

      {notice ? (
        <Alert variant="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      ) : null}
      {quotes.error ? <Alert variant="error">{quotes.error}</Alert> : null}
      {actionError && !removeTarget ? <Alert variant="error">{actionError}</Alert> : null}

      <DataTable
        columns={columns}
        data={quotes.items}
        loading={quotes.loading}
        pagination={quotes.pagination}
        getRowId={(quote) => quote._id}
        emptyIcon={<FileText className="size-5" />}
        emptyMessage="No quotes yet. Create one from a client or start a blank quote."
        onRowClick={
          canCreate || canEdit ? (quote) => navigate(`/app/quotes/${quote._id}`) : undefined
        }
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => {
          if (!removing) setRemoveTarget(null)
        }}
        onConfirm={() => void confirmRemove()}
        icon={<Trash2 className="size-5" />}
        title="Remove quote?"
        description={
          removeTarget
            ? `${removeTarget.quoteNumber} · ${quoteClientName(removeTarget)} · ${money(removeTarget.grandTotal)}`
            : undefined
        }
        confirmLabel="Remove quote"
        busyLabel="Removing…"
        busy={removing}
      >
        {actionError && removeTarget ? <Alert variant="error">{actionError}</Alert> : null}
        <p className="text-sm text-muted">
          {removeTarget && ['sent', 'approved', 'pending_approval'].includes(removeTarget.status)
            ? 'This quote was already in the approval or client flow. It will disappear from the list but stay in the database for audit.'
            : 'The quote will disappear from lists. It cannot be removed if a contract or project already uses it.'}
        </p>
      </ConfirmDialog>
    </Stack>
  )
}