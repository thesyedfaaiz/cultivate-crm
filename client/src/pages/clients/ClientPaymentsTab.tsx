import { useState, type FormEvent } from 'react'
import { Calendar, Check, DollarSign, FileSignature, FileText, Plus, Trash2, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Button,
  DataTable,
  Drawer,
  Field,
  IconButton,
  Input,
  PageKpis,
  Select,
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

function contractIdOf(payment: PaymentRecord) {
  return typeof payment.contractId === 'string' ? payment.contractId : payment.contractId._id
}

function contractLabel(payment: PaymentRecord) {
  if (typeof payment.contractId === 'string') return payment.contractId
  return payment.contractId.contractNumber || payment.contractId.title || 'Contract'
}

export function ClientPaymentsTab({
  clientId,
  canRecord,
  payments,
}: {
  clientId: string
  canRecord: boolean
  payments: ReturnType<typeof usePagedList<PaymentRecord, PaymentPage>>
}) {
  const navigate = useNavigate()
  const summary = payments.result.summary
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({ contractId: '', amount: '', paidAt: todayInput(), note: '' })

  const payable = (summary?.contracts ?? []).filter((contract) => contract.balance > 0)
  const selected = payable.find((contract) => contract._id === form.contractId)

  function openForm() {
    setForm({
      contractId: payable[0]?._id ?? '',
      amount: '',
      paidAt: todayInput(),
      note: '',
    })
    setFormError('')
    setOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.contractId) {
      setFormError('Choose a contract')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Amount must be greater than zero')
      return
    }
    if (selected && Math.round(amount * 100) > Math.round(selected.balance * 100)) {
      setFormError(`Amount is above the remaining balance of ${money(selected.balance)}`)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await paymentsService.record({
        clientId,
        contractId: form.contractId,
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
      className: 'w-32',
      cell: (payment) => (
        <span className="text-sm text-muted">{formatDate(payment.paidAt)}</span>
      ),
    },
    {
      id: 'contract',
      header: 'Contract',
      cell: (payment) => <strong>{contractLabel(payment)}</strong>,
    },
    {
      id: 'amount',
      header: 'Amount',
      className: 'w-32',
      cell: (payment) => money(payment.amount),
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

  return (
    <Stack className="gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
          <Wallet className="size-5" />
          <h3 className="text-base font-bold text-ink">Payments</h3>
        </div>
        {canRecord ? (
          <Button type="button" size="sm" onClick={openForm} disabled={payable.length === 0} icon={<Plus className="size-4" />}>
            Record payment
          </Button>
        ) : null}
      </div>

      <PageKpis
        loading={payments.initialLoading}
        items={[
          {
            id: 'received',
            label: 'Received',
            value: money(summary?.received ?? 0),
            icon: <DollarSign className="size-5" />,
            tone: 'forest',
          },
          {
            id: 'outstanding',
            label: 'Outstanding',
            value: money(summary?.outstanding ?? 0),
            hint: 'Contract value still unpaid',
            icon: <Wallet className="size-5" />,
            tone: 'gold',
          },
        ]}
      />

      {!payments.initialLoading && canRecord && payable.length === 0 ? (
        <p className="text-sm text-muted">
          {summary?.contracts.length
            ? 'Every signed contract for this client is paid in full.'
            : 'A payment can be recorded once this client has a signed, active, or closed contract.'}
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
        emptyMessage="No payments recorded for this client yet."
        onRowClick={(payment) => navigate(`/app/contracts/${contractIdOf(payment)}`)}
      />

      <Drawer
        open={open}
        onClose={() => !saving && setOpen(false)}
        icon={<DollarSign className="size-5" />}
        title="Record payment"
        description="A received amount against one contract. It does not create an invoice."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="record-payment-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : 'Save payment'}
            </Button>
          </>
        }
      >
        <form id="record-payment-form" className="space-y-3" onSubmit={onSubmit}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <Field label="Contract" htmlFor="payment-contract" requiredMark>
            <Select
              leadingIcon={<FileSignature className="size-4" />}
              id="payment-contract"
              required
              value={form.contractId}
              onChange={(event) => setForm((current) => ({ ...current, contractId: event.target.value }))}
            >
              {payable.map((contract) => (
                <option key={contract._id} value={contract._id}>
                  {contract.contractNumber} — {money(contract.balance)} left
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount" htmlFor="payment-amount" requiredMark>
            <Input
              leadingIcon={<DollarSign className="size-4" />}
              id="payment-amount"
              type="number"
              min={0.01}
              step="0.01"
              required
              value={form.amount}
              onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            />
          </Field>
          <Field label="Date received" htmlFor="payment-date" requiredMark>
            <Input
              leadingIcon={<Calendar className="size-4" />}
              id="payment-date"
              type="date"
              required
              max={todayInput()}
              value={form.paidAt}
              onChange={(event) => setForm((current) => ({ ...current, paidAt: event.target.value }))}
            />
          </Field>
          <Field label="Note" htmlFor="payment-note">
            <Textarea
              leadingIcon={<FileText className="size-4" />}
              id="payment-note"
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
