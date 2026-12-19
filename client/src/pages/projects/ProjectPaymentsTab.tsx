import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  Calendar,
  Check,
  CreditCard,
  DollarSign,
  FileText,
  Handshake,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  Stack,
  Textarea,
  type DataTableColumn,
} from '../../components/ui'
import type { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/formatDate'
import { PaymentMethodPill } from '../../components/payments/PaymentMethodPill'
import { partnerKindLabel, PAYMENT_METHODS } from '../../lib/paymentMethods'
import { PARTNER_TRADES, partnerTradeLabel } from '../../lib/partnerTrades'
import { paymentsService } from '../../services'
import type { PaymentPage } from '../../services/payments.types'
import { money } from '../../types/quote'
import type { PaymentRecord, PaymentSummary } from '../../types/payment'

export type PaymentSide = 'client' | 'partner'

export type PaymentQuery = {
  method: string
  partnerType: string
  trade: string
  q: string
}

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

function kindVariant(kind?: string) {
  if (kind === 'designer') return 'purple' as const
  if (kind === 'both') return 'forest' as const
  return 'blue' as const
}

type PayForm = {
  amount: string
  paidAt: string
  note: string
  method: string
  partnerId: string
  trade: string
}

const emptyForm = (): PayForm => ({
  amount: '',
  paidAt: todayInput(),
  note: '',
  method: 'bank_transfer',
  partnerId: '',
  trade: '',
})

type VoidBridge = {
  direction: PaymentSide
  partnerId?: string
  freed: number
  prior: number
}

function voidCredit(bridge: VoidBridge | null, direction: PaymentSide, partnerId: string | undefined, listed: number) {
  if (!bridge || bridge.direction !== direction) return 0
  if (direction === 'partner' && bridge.partnerId !== partnerId) return 0
  return listed > bridge.prior - bridge.freed + 0.004 ? bridge.freed : 0
}

function PayStat({
  icon,
  iconClass,
  value,
  label,
  hint,
}: {
  icon: ReactNode
  iconClass: string
  value: string
  label: string
  hint: string
}) {
  return (
    <div className="rounded-2xl border border-line bg-white/80 px-4 py-3.5 dark:bg-white/5">
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${iconClass}`}>{icon}</span>
        <div className="min-w-0">
          <p className="text-xl font-bold tracking-tight text-ink">{value}</p>
          <p className="text-sm font-semibold text-ink">{label}</p>
          <p className="text-xs text-muted">{hint}</p>
        </div>
      </div>
    </div>
  )
}

const NO_PARTNER_REASON = 'No partners on this project.'

export function ProjectPaymentsTab({
  projectId,
  canRecord,
  payments,
  side,
  onSideChange,
  query,
  onQueryChange,
}: {
  projectId: string
  canRecord: boolean
  payments: ReturnType<typeof usePagedList<PaymentRecord, PaymentPage>>
  side: PaymentSide
  onSideChange: (side: PaymentSide) => void
  query: PaymentQuery
  onQueryChange: (query: PaymentQuery) => void
}) {
  const summary: PaymentSummary | undefined = payments.result.summary
  const contract = summary?.contract ?? summary?.contracts?.[0]
  const people = summary?.partners?.people ?? []
  const partnerLocked = !payments.initialLoading && people.length === 0
  const paymentSides = [
    { id: 'client', label: 'Client payments (money in)', icon: <Wallet className="size-4" /> },
    {
      id: 'partner',
      label: 'Partner payments (money out)',
      icon: <Handshake className="size-4" />,
      disabled: partnerLocked,
      disabledReason: partnerLocked ? NO_PARTNER_REASON : undefined,
    },
  ]
  const drawerSides = [
    { id: 'client', label: 'Client', icon: <Wallet className="size-4" /> },
    {
      id: 'partner',
      label: 'Partner',
      icon: <Handshake className="size-4" />,
      disabled: partnerLocked,
      disabledReason: partnerLocked ? NO_PARTNER_REASON : undefined,
    },
  ]
  const listedReceived = contract?.received ?? summary?.received ?? 0
  const listedBalance = contract?.balance ?? 0
  const partnerTotals = summary?.partners

  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [correcting, setCorrecting] = useState(false)
  const [lockedSide, setLockedSide] = useState<PaymentSide | null>(null)
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null)
  const [voidBridge, setVoidBridge] = useState<VoidBridge | null>(null)
  const [form, setForm] = useState<PayForm>(emptyForm)
  const [search, setSearch] = useState(query.q)

  const drawerSide = lockedSide ?? side
  const selected = people.find((person) => person.partnerId === form.partnerId)
  const clientCredit = voidCredit(voidBridge, 'client', undefined, listedReceived)
  const clientBalance = listedBalance + clientCredit
  const clientReceived = Math.max(0, listedReceived - clientCredit)
  const partnerListedPaid = selected?.paid ?? 0
  const partnerCredit = voidCredit(voidBridge, 'partner', form.partnerId, partnerListedPaid)
  const partnerBalance = (selected?.balance ?? 0) + partnerCredit
  const balance = drawerSide === 'partner' ? partnerBalance : clientBalance
  const clientRoom = clientBalance > 0.004
  const partnerRoom = people.some((person) => person.balance > 0.004)
  const canAdd = canRecord && (side === 'partner' ? partnerRoom : clientRoom)

  useEffect(() => {
    if (partnerLocked && side === 'partner' && !correcting) onSideChange('client')
  }, [partnerLocked, side, correcting, onSideChange])

  useEffect(() => {
    setSearch(query.q)
  }, [query.q])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (search !== query.q) onQueryChange({ ...query, q: search })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, query, onQueryChange])

  function closeForm() {
    if (saving) return
    setOpen(false)
    setCorrecting(false)
    setLockedSide(null)
    setVoidBridge(null)
    setFormError('')
  }

  function openForm() {
    setForm(emptyForm())
    setCorrecting(false)
    setLockedSide(null)
    setVoidBridge(null)
    setFormError('')
    setOpen(true)
  }

  function choosePartner(partnerId: string) {
    const person = people.find((item) => item.partnerId === partnerId)
    setForm((current) => ({
      ...current,
      partnerId,
      trade: person?.trade ?? '',
    }))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Amount must be greater than zero')
      return
    }
    if (!form.method) {
      setFormError('Choose a payment method')
      return
    }
    if (drawerSide === 'partner' && !form.partnerId) {
      setFormError('Choose a partner assigned on this project')
      return
    }
    if (Math.round(amount * 100) > Math.round(balance * 100)) {
      setFormError(`Amount is above the remaining balance of ${money(Math.max(0, balance))}`)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await paymentsService.record({
        projectId,
        direction: drawerSide,
        amount,
        paidAt: form.paidAt,
        method: form.method,
        note: form.note.trim() || undefined,
        ...(drawerSide === 'partner'
          ? { partnerId: form.partnerId, trade: form.trade || undefined }
          : {}),
      })
      setOpen(false)
      setCorrecting(false)
      setLockedSide(null)
      setVoidBridge(null)
      if (drawerSide !== side) onSideChange(drawerSide)
      payments.reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function voidAndRerecord(payment: PaymentRecord) {
    const direction: PaymentSide = payment.direction === 'partner' ? 'partner' : 'client'
    const prior = direction === 'partner'
      ? (people.find((person) => person.partnerId === payment.partnerId)?.paid ?? partnerTotals?.paid ?? 0)
      : listedReceived
    setSaving(true)
    setFormError('')
    try {
      await paymentsService.void(payment._id)
      setVoidBridge({
        direction,
        partnerId: payment.partnerId,
        freed: payment.amount,
        prior,
      })
      setForm({
        amount: String(payment.amount),
        paidAt: paidAtInput(payment.paidAt),
        note: payment.note?.trim() || '',
        method: payment.method || 'bank_transfer',
        partnerId: payment.partnerId || '',
        trade: payment.trade || '',
      })
      setVoidTarget(null)
      setCorrecting(true)
      setLockedSide(direction)
      if (direction !== side) onSideChange(direction)
      setOpen(true)
      payments.reload()
    } catch (err) {
      setVoidTarget(null)
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const voidAction: DataTableColumn<PaymentRecord> = {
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
  }

  const clientColumns: Array<DataTableColumn<PaymentRecord>> = [
    {
      id: 'date',
      header: 'Received at',
      className: 'w-32 whitespace-nowrap',
      cell: (payment) => <span className="text-sm text-muted">{formatDate(payment.paidAt)}</span>,
    },
    {
      id: 'amount',
      header: 'Amount',
      className: 'w-28 whitespace-nowrap',
      cell: (payment) => <strong>{money(payment.amount)}</strong>,
    },
    {
      id: 'method',
      header: 'Payment method',
      className: 'w-40',
      cell: (payment) => <PaymentMethodPill method={payment.method} />,
    },
    {
      id: 'note',
      header: 'Note',
      cell: (payment) => payment.note?.trim() || '—',
    },
    {
      id: 'recordedBy',
      header: 'Recorded by',
      className: 'w-[18%]',
      cell: (payment) => <span className="text-sm text-muted">{payment.recordedByName || '—'}</span>,
    },
    voidAction,
  ]

  const partnerColumns: Array<DataTableColumn<PaymentRecord>> = [
    {
      id: 'date',
      header: 'Paid at',
      className: 'w-32 whitespace-nowrap',
      cell: (payment) => <span className="text-sm text-muted">{formatDate(payment.paidAt)}</span>,
    },
    {
      id: 'partner',
      header: 'Partner',
      cell: (payment) => <span className="font-medium">{payment.partnerName || '—'}</span>,
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-40',
      cell: (payment) =>
        payment.partnerType ? (
          <Badge variant={kindVariant(payment.partnerType)}>{partnerKindLabel(payment.partnerType)}</Badge>
        ) : (
          '—'
        ),
    },
    {
      id: 'trade',
      header: 'Trade',
      cell: (payment) => partnerTradeLabel(payment.trade) || '—',
    },
    {
      id: 'amount',
      header: 'Amount',
      className: 'w-28 whitespace-nowrap',
      cell: (payment) => <strong>{money(payment.amount)}</strong>,
    },
    {
      id: 'method',
      header: 'Payment method',
      className: 'w-40',
      cell: (payment) => <PaymentMethodPill method={payment.method} />,
    },
    {
      id: 'note',
      header: 'Note',
      cell: (payment) => payment.note?.trim() || '—',
    },
    {
      id: 'recordedBy',
      header: 'Recorded by',
      className: 'w-[16%]',
      cell: (payment) => <span className="text-sm text-muted">{payment.recordedByName || '—'}</span>,
    },
    voidAction,
  ]

  const contractValue = contract?.currentValue ?? 0
  const receivedPercent = contractValue > 0 ? Math.min(100, Math.round((clientReceived / contractValue) * 100)) : 0
  const owed = partnerTotals?.owed ?? 0
  const paid = partnerTotals?.paid ?? 0
  const paidPercent = owed > 0 ? Math.min(100, Math.round((paid / owed) * 100)) : 0
  const displayPartnerDue = partnerTotals?.balance ?? 0

  const contractLabel = contract
    ? `${contract.contractNumber}${contract.title ? ` · ${contract.title}` : ''}`
    : 'this project'

  return (
    <Stack className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <Wallet className="size-5" />
            <h3 className="text-base font-bold text-ink">Project payments</h3>
          </div>
          <p className="mt-1 text-sm text-muted">Against {contractLabel}</p>
        </div>
        {canRecord ? (
          <Button type="button" onClick={openForm} disabled={!canAdd} icon={<Plus className="size-4" />}>
            Record payment
          </Button>
        ) : null}
      </div>

      <SegmentedControl
        className="inline-flex w-fit self-start sm:w-fit"
        value={side}
        onChange={(id) => onSideChange(id as PaymentSide)}
        items={paymentSides}
      />

      {side === 'client' ? (
        <div className="grid gap-3 md:grid-cols-3">
          <PayStat
            icon={<DollarSign className="size-5" />}
            iconClass="bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200"
            value={money(contractValue)}
            label="Client owes"
            hint="Contract sell value — not job cost"
          />
          <PayStat
            icon={<Check className="size-5" />}
            iconClass="bg-forest-100 text-forest-800 dark:bg-forest-500/20 dark:text-forest-200"
            value={money(clientReceived)}
            label="Received"
            hint={contract ? `${receivedPercent}% of contract` : 'Nothing received yet'}
          />
          <PayStat
            icon={<Wallet className="size-5" />}
            iconClass="bg-gold-100 text-gold-800 dark:bg-gold-500/20 dark:text-gold-200"
            value={money(Math.max(0, clientBalance))}
            label="Balance due"
            hint="Still unpaid on this contract"
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <PayStat
            icon={<Handshake className="size-5" />}
            iconClass="bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200"
            value={money(owed)}
            label="Owed to partners"
            hint={people.length ? 'Cost of services assigned to partners' : 'No partner on a quote line yet'}
          />
          <PayStat
            icon={<Check className="size-5" />}
            iconClass="bg-forest-100 text-forest-800 dark:bg-forest-500/20 dark:text-forest-200"
            value={money(paid)}
            label="Paid"
            hint={owed > 0 ? `${paidPercent}% of owed` : 'Nothing owed yet'}
          />
          <PayStat
            icon={<Wallet className="size-5" />}
            iconClass="bg-gold-100 text-gold-800 dark:bg-gold-500/20 dark:text-gold-200"
            value={money(displayPartnerDue)}
            label="Balance to pay"
            hint="Still unpaid to partners"
          />
        </div>
      )}

      <p className="text-xs text-muted">
        {side === 'client'
          ? 'Client payments track what the client paid against the contract. Job cost can differ. Corrections use void & re-record so the original row stays in the audit trail.'
          : 'Partner payments track what is paid to subcontractors and designers chosen on the quote. Corrections use void & re-record so the original row stays in the audit trail.'}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {side === 'partner' ? (
          <>
            <Select
              size="sm"
              aria-label="Partner type"
              className="w-full sm:w-52"
              value={query.partnerType}
              onChange={(event) => onQueryChange({ ...query, partnerType: event.target.value })}
            >
              <option value="">Type: All</option>
              <option value="subcontractor">Subcontractor</option>
              <option value="designer">Designer</option>
              <option value="both">Subcontractor & designer</option>
            </Select>
            <Select
              size="sm"
              aria-label="Trade"
              className="w-full sm:w-52"
              value={query.trade}
              onChange={(event) => onQueryChange({ ...query, trade: event.target.value })}
            >
              <option value="">Trade: All</option>
              {PARTNER_TRADES.map((trade) => (
                <option key={trade.id} value={trade.id}>
                  {trade.label}
                </option>
              ))}
            </Select>
          </>
        ) : (
          <Select
            size="sm"
            aria-label="Payment method"
            className="w-full sm:w-52"
            value={query.method}
            onChange={(event) => onQueryChange({ ...query, method: event.target.value })}
          >
            <option value="">Method: All</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method.id} value={method.id}>
                {method.label}
              </option>
            ))}
          </Select>
        )}
        <Input
          size="sm"
          className="w-full sm:ml-auto sm:max-w-xs"
          leadingIcon={<Search className="size-4" />}
          aria-label={side === 'partner' ? 'Search partner payments' : 'Search payments'}
          placeholder={side === 'partner' ? 'Search partner' : 'Search payment'}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {!payments.initialLoading && canRecord && !canAdd && !open ? (
        <p className="text-sm text-muted">
          {side === 'partner'
            ? people.length
              ? 'Partners on this project are paid in full.'
              : 'Choose a subcontractor or designer on a quote line before recording a partner payment.'
            : contract
              ? 'This project contract is paid in full.'
              : 'Payments can be recorded once the linked contract is signed, active, or completed.'}
        </p>
      ) : null}
      {payments.error ? <Alert variant="error">{payments.error}</Alert> : null}
      {formError && !open ? <Alert variant="error">{formError}</Alert> : null}

      <DataTable
        key={side}
        columns={side === 'partner' ? partnerColumns : clientColumns}
        data={payments.items}
        getRowId={(payment) => payment._id}
        loading={payments.initialLoading}
        pagination={payments.pagination}
        emptyIcon={side === 'partner' ? <Handshake className="size-5" /> : <Wallet className="size-5" />}
        emptyMessage={
          side === 'partner'
            ? 'No partner payments recorded on this project yet.'
            : 'No client payments recorded on this project yet.'
        }
      />

      <Drawer
        open={open}
        onClose={closeForm}
        icon={<DollarSign className="size-5" />}
        title={correcting ? 'Re-record payment' : 'Record payment'}
        description={
          drawerSide === 'partner'
            ? `Partner payment for this project. Remaining ${money(Math.max(0, balance))}. To correct later, void & re-record.`
            : `Client payment against ${contract?.contractNumber ?? 'the contract'}. Remaining ${money(Math.max(0, balance))}. To correct later, void & re-record.`
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" form="project-record-payment-form" disabled={saving} icon={<Check className="size-4" />}>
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
          ) : (
            <SegmentedControl
              className="inline-flex w-fit self-start sm:w-fit"
              value={drawerSide}
              onChange={(id) => onSideChange(id as PaymentSide)}
              items={drawerSides}
            />
          )}
          {drawerSide === 'partner' ? (
            <>
              <Field label="Partner" htmlFor="project-payment-partner" requiredMark>
                <Select
                  id="project-payment-partner"
                  required
                  value={form.partnerId}
                  disabled={people.length === 0}
                  onChange={(event) => choosePartner(event.target.value)}
                >
                  <option value="">{people.length ? 'Select partner' : 'No partners on this project'}</option>
                  {people.map((person) => (
                    <option key={person.partnerId} value={person.partnerId}>
                      {person.name} · {money(person.balance)} left
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="-mt-1 text-xs text-muted">Showing only partners assigned on this project’s quote.</p>
              <Field label="Type" htmlFor="project-payment-type">
                <Input id="project-payment-type" value={partnerKindLabel(selected?.type) || '—'} disabled readOnly />
              </Field>
              <Field label="Trade" htmlFor="project-payment-trade">
                <Select
                  id="project-payment-trade"
                  value={form.trade}
                  onChange={(event) => setForm((current) => ({ ...current, trade: event.target.value }))}
                >
                  <option value="">No trade</option>
                  {PARTNER_TRADES.map((trade) => (
                    <option key={trade.id} value={trade.id}>
                      {trade.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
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
          <Field
            label={drawerSide === 'partner' ? 'Date paid' : 'Date received'}
            htmlFor="project-payment-date"
            requiredMark
          >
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
          <Field label="Payment method" htmlFor="project-payment-method" requiredMark>
            <Select
              id="project-payment-method"
              leadingIcon={<CreditCard className="size-4" />}
              required
              value={form.method}
              onChange={(event) => setForm((current) => ({ ...current, method: event.target.value }))}
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.label}
                </option>
              ))}
            </Select>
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
            ? `${money(voidTarget.amount)} on ${formatDate(voidTarget.paidAt)} will be voided.`
            : undefined
        }
        confirmLabel="Void & re-record"
        busyLabel="Voiding…"
        busy={saving}
      >
        <p className="text-sm text-muted">
          The original payment stays in the audit trail. Amounts are never edited in place. The corrected
          amount is entered next.
        </p>
      </ConfirmDialog>
    </Stack>
  )
}
