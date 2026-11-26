import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeftRight, Check, FileText, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Modal,
  Stack,
  TableName,
  Textarea,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { accessService, quotesService } from '../../services'
import type { ApprovalRequestRecord } from '../../types/auth'
import { money, quoteProfitOnCostPercent, type QuoteRecord } from '../../types/quote'

function clientName(quote: QuoteRecord) {
  if (!quote.clientId || typeof quote.clientId === 'string') return '—'
  return quote.clientId.name
}

export function ApprovalQueue({
  canDecide,
  refreshToken,
  onLoading,
}: {
  canDecide: boolean
  refreshToken: number
  onLoading?: (loading: boolean) => void
}) {
  const navigate = useNavigate()
  const [acting, setActing] = useState(false)
  const [error, setError] = useState('')
  const [reject, setReject] = useState<
    | { kind: 'quote'; id: string; label: string }
    | { kind: 'change_order'; id: string; label: string }
    | null
  >(null)
  const [note, setNote] = useState('')

  const quotes = usePagedList<QuoteRecord>({
    filters: { status: 'pending_approval', refreshToken },
    load: (paging) => quotesService.list({ status: 'pending_approval', ...paging }),
  })
  const changes = usePagedList<ApprovalRequestRecord>({
    filters: { status: 'pending', refreshToken },
    load: (paging) =>
      accessService.listApprovals({
        status: 'pending',
        resourceType: 'contract_change_order',
        ...paging,
      }),
  })

  useEffect(() => {
    onLoading?.(quotes.loading || changes.loading)
  }, [quotes.loading, changes.loading, onLoading])

  async function approveQuote(quoteId: string) {
    setActing(true)
    setError('')
    try {
      await quotesService.decide(quoteId, { decision: 'approved' })
      quotes.reload()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActing(false)
    }
  }

  async function approveChange(approvalId: string) {
    setActing(true)
    setError('')
    try {
      await accessService.decideApproval(approvalId, { decision: 'approved' })
      changes.reload()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActing(false)
    }
  }

  async function onReject(event: FormEvent) {
    event.preventDefault()
    if (!reject) return
    setActing(true)
    setError('')
    try {
      if (reject.kind === 'quote') {
        await quotesService.decide(reject.id, { decision: 'rejected', decisionNote: note.trim() || undefined })
        quotes.reload()
      } else {
        await accessService.decideApproval(reject.id, {
          decision: 'rejected',
          decisionNote: note.trim() || undefined,
        })
        changes.reload()
      }
      setReject(null)
      setNote('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActing(false)
    }
  }

  const quoteColumns: Array<DataTableColumn<QuoteRecord>> = [
    {
      id: 'quote',
      header: 'Quote',
      cell: (quote) => <TableName name={quote.quoteNumber} description={quote.title} />,
    },
    {
      id: 'client',
      header: 'Client',
      cell: (quote) => clientName(quote),
    },
    {
      id: 'total',
      header: 'Total',
      className: 'w-28',
      cell: (quote) => money(quote.grandTotal),
    },
    {
      id: 'margin',
      header: 'Profit%',
      className: 'w-24',
      cell: (quote) => `${Math.round(quoteProfitOnCostPercent(quote))}%`,
    },
    createdAtColumn<QuoteRecord>(),
    {
      id: 'actions',
      header: '',
      className: 'w-44',
      cell: (quote) =>
        canDecide ? (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={acting}
              icon={<Check className="size-4" />}
              onClick={(event) => {
                event.stopPropagation()
                void approveQuote(quote._id)
              }}
            >
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={acting}
              icon={<X className="size-4" />}
              onClick={(event) => {
                event.stopPropagation()
                setNote('')
                setError('')
                setReject({ kind: 'quote', id: quote._id, label: quote.quoteNumber })
              }}
            >
              Reject
            </Button>
          </div>
        ) : (
          <Badge variant="warning" icon={<FileText className="size-3" />}>
            Waiting
          </Badge>
        ),
    },
  ]

  const changeColumns: Array<DataTableColumn<ApprovalRequestRecord>> = [
    {
      id: 'contract',
      header: 'Contract',
      cell: (item) => (
        <TableName
          name={item.metadata?.contractNumber || 'Change order'}
          description={item.metadata?.description || item.reason || '—'}
        />
      ),
    },
    {
      id: 'value',
      header: 'Change',
      className: 'w-28',
      cell: (item) => money(item.metadata?.value ?? (item.requestedAmountCents ?? 0) / 100),
    },
    createdAtColumn<ApprovalRequestRecord>(),
    {
      id: 'actions',
      header: '',
      className: 'w-44',
      cell: (item) =>
        canDecide ? (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={acting}
              icon={<Check className="size-4" />}
              onClick={(event) => {
                event.stopPropagation()
                void approveChange(item._id)
              }}
            >
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={acting}
              icon={<X className="size-4" />}
              onClick={(event) => {
                event.stopPropagation()
                setNote('')
                setError('')
                setReject({
                  kind: 'change_order',
                  id: item._id,
                  label: item.metadata?.contractNumber || 'this change order',
                })
              }}
            >
              Reject
            </Button>
          </div>
        ) : (
          <Badge variant="warning" icon={<ArrowLeftRight className="size-3" />}>
            Waiting
          </Badge>
        ),
    },
  ]

  return (
    <Stack className="gap-5">
      {error && !reject ? <Alert variant="error">{error}</Alert> : null}
      {quotes.error ? <Alert variant="error">{quotes.error}</Alert> : null}
      {changes.error ? <Alert variant="error">{changes.error}</Alert> : null}
      <Stack className="gap-3">
        <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
          <FileText className="size-5" />
          <h3 className="text-base font-bold text-ink">Quotes waiting</h3>
        </div>
        <DataTable
          columns={quoteColumns}
          data={quotes.items}
          getRowId={(quote) => quote._id}
          loading={quotes.initialLoading}
          pagination={quotes.pagination}
          emptyIcon={<FileText className="size-5" />}
          emptyMessage="No quotes are waiting for approval."
          onRowClick={(quote) => navigate(`/app/quotes/${quote._id}`)}
        />
      </Stack>
      <Stack className="gap-3">
        <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
          <ArrowLeftRight className="size-5" />
          <h3 className="text-base font-bold text-ink">Change orders waiting</h3>
        </div>
        <DataTable
          columns={changeColumns}
          data={changes.items}
          getRowId={(item) => item._id}
          loading={changes.initialLoading}
          pagination={changes.pagination}
          emptyIcon={<ArrowLeftRight className="size-5" />}
          emptyMessage="No change orders are waiting for approval."
          onRowClick={(item) => {
            const contractId = item.metadata?.contractId
            if (contractId) navigate(`/app/contracts/${contractId}`)
          }}
        />
      </Stack>
      <Modal
        open={Boolean(reject)}
        onClose={() => !acting && setReject(null)}
        icon={<X className="size-5" />}
        title="Reject"
        description={
          reject
            ? reject.kind === 'quote'
              ? `${reject.label} goes back to draft so it can be revised.`
              : `${reject.label} stays off the contract value.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={acting} onClick={() => setReject(null)}>
              Cancel
            </Button>
            <Button type="submit" form="reject-approval-form" disabled={acting} icon={<X className="size-4" />}>
              {acting ? 'Saving…' : 'Reject'}
            </Button>
          </>
        }
      >
        <form id="reject-approval-form" className="space-y-3" onSubmit={onReject}>
          {error ? <Alert variant="error">{error}</Alert> : null}
          <Field label="Note" htmlFor="reject-note">
            <Textarea
              leadingIcon={<FileText className="size-4" />}
              id="reject-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Optional reason"
            />
          </Field>
        </form>
      </Modal>
    </Stack>
  )
}
