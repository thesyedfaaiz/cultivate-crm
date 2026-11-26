import { useState, type FormEvent } from 'react'
import { Calendar, Check, DollarSign, FileText, Plus, Trash2, Wallet } from 'lucide-react'
import {
  Alert,
  Button,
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
  const balance = contract?.balance ?? 0
  const canAdd = canRecord && balance > 0.004

  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({ amount: '', paidAt: todayInput(), note: '' })

  function openForm() {
    setForm({ amount: '', paidAt: todayInput(), note: '' })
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
      payments.reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function voidPayment(paymentId: string) {
    setSaving(true)
    try {
      await paymentsService.void(paymentId)
      payments.reload()
    } catch (err) {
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
      className: 'w-32 whitespace-nowrap',
      cell: (payment) => <strong>{money(payment.amount)}</strong>,
    },
    {
      id: 'note',
      header: 'Note',
      cell: (payment) => payment.note || payment.recordedByName || '—',
    },
    createdAtColumn<PaymentRecord>(),
    {
      id: 'actions',
      header: '',
      className: 'w-16',
      cell: (payment) =>
        canRecord ? (
          <IconButton
            aria-label="Void payment"
            tone="danger"
            onClick={(event) => {
              event.stopPropagation()
              void voidPayment(payment._id)
            }}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        ) : null,
    },
  ]

  const paidPercent =
    contract && contract.currentValue > 0
      ? Math.min(100, Math.round((contract.received / contract.currentValue) * 100))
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
            label: 'Contract value',
            value: money(contract?.currentValue ?? 0),
            icon: <DollarSign className="size-5" />,
            tone: 'blue',
          },
          {
            id: 'received',
            label: 'Received',
            value: money(contract?.received ?? summary?.received ?? 0),
            hint: contract ? `${paidPercent}% of contract` : undefined,
            icon: <Check className="size-5" />,
            tone: 'forest',
          },
          {
            id: 'balance',
            label: 'Balance due',
            value: money(Math.max(0, balance)),
            icon: <Wallet className="size-5" />,
            tone: 'gold',
          },
        ]}
      />

      {!payments.initialLoading && canRecord && !canAdd ? (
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
        onClose={() => !saving && setOpen(false)}
        icon={<DollarSign className="size-5" />}
        title="Record payment"
        description={
          contract
            ? `Received amount against ${contract.contractNumber}. Remaining ${money(balance)}.`
            : 'Received amount against this project’s contract.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="project-record-payment-form"
              disabled={saving}
              icon={<Check className="size-4" />}
            >
              {saving ? 'Saving…' : 'Save payment'}
            </Button>
          </>
        }
      >
        <form id="project-record-payment-form" className="space-y-3" onSubmit={onSubmit}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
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
    </Stack>
  )
}
