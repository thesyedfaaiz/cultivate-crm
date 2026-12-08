import { useState, type FormEvent } from 'react'
import { Calendar, Check, DollarSign, FileText, Plus, Trash2, Wallet } from 'lucide-react'
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  IconButton,
  Input,
  PageKpis,
  Stack,
  Textarea,
  type DataTableColumn,
} from '../../components/ui'
import type { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatDate } from '../../lib/formatDate'
import { paymentsService } from '../../services'
import type { PaymentPage } from '../../services/payments.types'
import { money } from '../../types/quote'
import type { PaymentRecord } from '../../types/payment'

function todayInput() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

function paidAtInput(value: string) {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value)
  return match?.[1] ?? todayInput()
}

export function ProjectPaymentsTab({
  projectId,
  canRecord,
  payments,
}: {
  projectId: string
  canRecord: boolean
  payments: ReturnType<typeof usePagedList<PaymentRecord, PaymentPage>>
}) {
  const summary = payments.result.summary
  const contract = summary?.contract ?? summary?.contracts?.[0]
  const listedReceived = contract?.received ?? summary?.received ?? 0
  const listedBalance = contract?.balance ?? 0

  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [correcting, setCorrecting] = useState(false)
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null)
  /** Bridge until list summary absorbs a just-voided amount (priorReceived → priorReceived - freed). */
  const [voidBridge, setVoidBridge] = useState<{ freed: number; priorReceived: number } | null>(null)
  const [form, setForm] = useState({ amount: '', paidAt: todayInput(), note: '' })

  const voidCredit =
    voidBridge && listedReceived > voidBridge.priorReceived - voidBridge.freed + 0.004
      ? voidBridge.freed
      : 0
  const balance = listedBalance + voidCredit
  const received = Math.max(0, listedReceived - voidCredit)
  const canAdd = canRecord && balance > 0.004

  function closeForm() {
    if (saving) return
    setOpen(false)
    setCorrecting(false)
    setVoidBridge(null)
    setFormError('')
  }

  function openForm() {
    setForm({ amount: '', paidAt: todayInput(), note: '' })
    setCorrecting(false)
    setVoidBridge(null)
    setFormError('')
    setOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Amount must be greater than zero')
      return
    }
    if (Math.round(amount * 100) > Math.round(balance * 100)) {
      setFormError(`Amount is above the remaining balance of ${money(balance)}`)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await paymentsService.record({
        projectId,
        amount,
        paidAt: form.paidAt,
        note: form.note.trim() || undefined,
      })
      setOpen(false)
      setCorrecting(false)
      setVoidBridge(null)
      payments.reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function voidAndRerecord(payment: PaymentRecord) {
    setSaving(true)
    setFormError('')
    try {
      await paymentsService.void(payment._id)
      setVoidBridge({ freed: payment.amount, priorReceived: listedReceived })
      setForm({
        amount: String(payment.amount),
        paidAt: paidAtInput(payment.paidAt),
        note: payment.note?.trim() || '',
      })
      setVoidTarget(null)
      setCorrecting(true)
      setOpen(true)
      payments.reload()
    } catch (err) {
      setVoidTarget(null)
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<PaymentRecord>> = [
    {
      id: 'date',
      header: 'Paid at',
      className: 'w-32 whitespace-nowrap',
      cell: (payment) => (
        <span className="text-sm text-muted">{formatDate(payment.paidAt)}</span>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      className: 'w-28 whitespace-nowrap',
      cell: (payment) => <strong>{money(payment.amount)}</strong>,
    },
    {
      id: 'note',
      header: 'Note',
      className: 'w-[28%]',
      cell: (payment) => payment.note?.trim() || '—',
    },
    {
      id: 'recordedBy',
      header: 'Recorded by',
      className: 'w-[18%]',
      cell: (payment) => (
        <span className="text-sm text-muted">{payment.recordedByName || '—'}</span>
      ),
    },
    createdAtColumn<PaymentRecord>(),
    {
      id: 'actions',
      header: '',
      className: 'w-16',
      cell: (payment) =>
        canRecord ? (
          <IconButton
            aria-label="Void and re-record payment"
            title="Void & re-record"
            tone="danger"
            disabled={saving}
            onClick={(event) => {
              event.stopPropagation()
              setFormError('')
              setVoidTarget(payment)
            }}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        ) : null,
    },
  ]

  const paidPercent =
    contract && contract.currentValue > 0
      ? Math.min(100, Math.round((received / contract.currentValue) * 100))
      : 0

  return (
    <Stack className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <Wallet className="size-5" />
            <h3 className="text-base font-bold text-ink">Project payments</h3>
          </div>
          {contract ? (
            <p className="mt-1 text-sm text-muted">
              Against {contract.contractNumber}
              {contract.title ? ` · ${contract.title}` : ''}
            </p>
          ) : null}
        </div>
        {canRecord ? (
          <Button
            type="button"
            size="sm"
            onClick={openForm}
            disabled={!canAdd}
            icon={<Plus className="size-4" />}
          >
            Record payment
          </Button>
        ) : null}
      </div>

      <PageKpis
        loading={payments.initialLoading}
        items={[
          {
            id: 'value',
            label: 'Client owes',
            value: money(contract?.currentValue ?? 0),
            hint: 'Contract sell value — not job cost / budget',
            icon: <DollarSign className="size-5" />,
            tone: 'blue',
          },
          {
            id: 'received',
            label: 'Received',
            value: money(received),
            hint: contract ? `${Math.max(0, paidPercent)}% of contract` : undefined,
            icon: <Check className="size-5" />,
            tone: 'forest',
          },
          {
            id: 'balance',
            label: 'Balance due',
            value: money(Math.max(0, balance)),
            hint: 'Still unpaid on this contract',
            icon: <Wallet className="size-5" />,
            tone: 'gold',
          },
        ]}
      />

      <p className="text-xs text-muted">
        Payments track what the client paid against the contract. Project budget / actual cost are job
        costs and may differ. Corrections use void &amp; re-record so the audit trail stays intact —
        amounts are never edited in place.
      </p>

      {!payments.initialLoading && canRecord && !canAdd && !open ? (
        <p className="text-sm text-muted">
          {contract
            ? 'This project contract is paid in full.'
            : 'Payments can be recorded once the linked contract is signed, active, or closed.'}
        </p>
      ) : null}
      {payments.error ? <Alert variant="error">{payments.error}</Alert> : null}
      {formError && !open ? <Alert variant="error">{formError}</Alert> : null}

      <DataTable
        columns={columns}
        data={payments.items}
        getRowId={(payment) => payment._id}
        loading={payments.initialLoading}
        pagination={payments.pagination}
        emptyIcon={<Wallet className="size-5" />}
        emptyMessage="No payments recorded on this project yet."
      />

      <Drawer
        open={open}
        onClose={closeForm}
        icon={<DollarSign className="size-5" />}
        title={correcting ? 'Re-record payment' : 'Record payment'}
        description={
          correcting
            ? `Previous payment was voided (kept in audit). Enter the corrected amount. Remaining ${money(balance)}.`
            : contract
              ? `Client payment against ${contract.contractNumber}. Remaining ${money(balance)}. To correct later, void & re-record.`
              : 'Client payment against this project’s contract. To correct later, void & re-record.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={closeForm}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="project-record-payment-form"
              disabled={saving}
              icon={<Check className="size-4" />}
            >
              {saving ? 'Saving…' : correcting ? 'Save corrected payment' : 'Save payment'}
            </Button>
          </>
        }
      >
        <form id="project-record-payment-form" className="space-y-3" onSubmit={onSubmit}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          {correcting ? (
            <Alert variant="info" persistent>
              Original row stays voided for the audit trail. This creates a new payment record.
            </Alert>
          ) : null}
          <Field label="Amount" htmlFor="project-payment-amount" requiredMark>
            <Input
              leadingIcon={<DollarSign className="size-4" />}
              id="project-payment-amount"
              type="number"
              min={0.01}
              step="0.01"
              required
              value={form.amount}
              onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            />
          </Field>
          <Field label="Date received" htmlFor="project-payment-date" requiredMark>
            <Input
              leadingIcon={<Calendar className="size-4" />}
              id="project-payment-date"
              type="date"
              required
              max={todayInput()}
              value={form.paidAt}
              onChange={(event) => setForm((current) => ({ ...current, paidAt: event.target.value }))}
            />
          </Field>
          <Field label="Note" htmlFor="project-payment-note">
            <Textarea
              leadingIcon={<FileText className="size-4" />}
              id="project-payment-note"
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
              placeholder="Deposit, progress draw, final"
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        onConfirm={() => voidTarget && void voidAndRerecord(voidTarget)}
        icon={<Trash2 className="size-5" />}
        title="Void & re-record?"
        description={
          voidTarget
            ? `${money(voidTarget.amount)} received ${formatDate(voidTarget.paidAt)} will be voided.`
            : undefined
        }
        confirmLabel="Void & re-record"
        busyLabel="Voiding…"
        busy={saving}
      >
        <p className="text-sm text-muted">
          The original payment stays in the audit trail — amounts are never edited in place. The
          corrected amount is entered next.
        </p>
      </ConfirmDialog>
    </Stack>
  )
}
