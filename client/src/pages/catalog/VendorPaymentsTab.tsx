import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Calendar, Check, DollarSign, FileText, MapPin, Plus, Receipt, Search, Store, Trash2, Wallet } from 'lucide-react'
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  Field,
  IconButton,
  Input,
  KpiCard,
  KpiCardSkeleton,
  Drawer,
  Select,
  Stack,
  Textarea,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/formatDate'
import { PaymentMethodPill } from '../../components/payments/PaymentMethodPill'
import { PAYMENT_METHODS } from '../../lib/paymentMethods'
import { vendorPaymentsService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import { money } from '../../types/quote'
import type { VendorPaymentRecord } from '../../types/vendorPayment'
import type { VendorPaymentPage } from '../../services/vendorPayments.types'

export interface VendorOffice {
  id: string
  name: string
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

interface PayForm {
  locationId: string
  description: string
  amount: string
  paidAt: string
  method: string
  billNumber: string
  note: string
}

function emptyForm(locationId: string): PayForm {
  return {
    locationId,
    description: '',
    amount: '',
    paidAt: todayInput(),
    method: 'bank_transfer',
    billNumber: '',
    note: '',
  }
}

function officesFor(offices: VendorOffice[], permissionKey: 'payments.view' | 'payments.record') {
  const grant = useAuthStore.getState().permissions.find((item) => item.permissionKey === permissionKey)
  if (!grant || grant.scope !== 'location' || grant.locationIds.length === 0) return offices
  return offices.filter((office) => grant.locationIds.includes(office.id))
}

export function VendorPaymentsTab({
  vendorId,
  vendorName,
  offices,
}: {
  vendorId: string
  vendorName: string
  offices: VendorOffice[]
}) {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canRecord = hasPermission('payments.record')
  const visibleOffices = useMemo(() => officesFor(offices, 'payments.view'), [offices])
  const recordOffices = useMemo(() => officesFor(offices, 'payments.record'), [offices])
  const [method, setMethod] = useState('')
  const [officeId, setOfficeId] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [correcting, setCorrecting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [voidTarget, setVoidTarget] = useState<VendorPaymentRecord | null>(null)
  const [form, setForm] = useState<PayForm>(() => emptyForm(recordOffices[0]?.id ?? ''))

  const payments = usePagedList<VendorPaymentRecord, VendorPaymentPage>({
    filters: { vendorId, method, officeId, q },
    load: (paging) =>
      vendorPaymentsService.list(vendorId, {
        ...paging,
        method: method || undefined,
        locationId: officeId || undefined,
        q: q || undefined,
      }),
  })

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const paid = payments.result.summary?.paid ?? 0
  const filtered = Boolean(method || officeId || q)
  const drawerOffices = useMemo(() => {
    if (!form.locationId || recordOffices.some((office) => office.id === form.locationId)) return recordOffices
    const current = offices.find((office) => office.id === form.locationId)
    return current ? [current, ...recordOffices] : recordOffices
  }, [form.locationId, offices, recordOffices])

  function openForm() {
    setFormError('')
    setCorrecting(false)
    setForm(emptyForm(recordOffices[0]?.id ?? ''))
    setOpen(true)
  }

  function closeForm() {
    if (saving) return
    setOpen(false)
    setCorrecting(false)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const amount = Number(form.amount)
    if (!form.locationId) {
      setFormError('Choose an office.')
      return
    }
    if (!form.description.trim()) {
      setFormError('Say what this payment was for.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError('Enter an amount greater than zero.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await vendorPaymentsService.record(vendorId, {
        locationId: form.locationId,
        amount,
        paidAt: form.paidAt,
        method: form.method,
        description: form.description.trim(),
        billNumber: form.billNumber.trim() || undefined,
        note: form.note.trim() || undefined,
      })
      setOpen(false)
      setCorrecting(false)
      payments.reload()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function voidAndRerecord(payment: VendorPaymentRecord) {
    setSaving(true)
    setFormError('')
    try {
      await vendorPaymentsService.void(vendorId, payment._id)
      setForm({
        locationId: payment.locationId,
        description: payment.description,
        amount: String(payment.amount),
        paidAt: paidAtInput(payment.paidAt),
        method: payment.method || 'bank_transfer',
        billNumber: payment.billNumber ?? '',
        note: payment.note ?? '',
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

  const columns: Array<DataTableColumn<VendorPaymentRecord>> = [
    {
      id: 'paidAt',
      header: 'Paid at',
      className: 'whitespace-nowrap',
      cell: (payment) => formatDate(paidAtInput(payment.paidAt)),
    },
    {
      id: 'office',
      header: 'Office',
      cell: (payment) => payment.locationName || '—',
    },
    {
      id: 'for',
      header: 'For',
      className: 'max-w-[16rem]',
      cell: (payment) => (
        <span className="block truncate" title={payment.description}>
          {payment.description}
        </span>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      className: 'whitespace-nowrap text-right',
      headerClassName: 'text-right',
      cell: (payment) => <span className="font-semibold">{money(payment.amount)}</span>,
    },
    {
      id: 'method',
      header: 'Payment method',
      className: 'whitespace-nowrap',
      cell: (payment) => <PaymentMethodPill method={payment.method} />,
    },
    {
      id: 'bill',
      header: 'Bill no.',
      className: 'whitespace-nowrap',
      cell: (payment) => payment.billNumber || '—',
    },
    {
      id: 'by',
      header: 'Recorded by',
      cell: (payment) => <span className="text-sm text-muted">{payment.recordedByName || '—'}</span>,
    },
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

  return (
    <Stack className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <Wallet className="size-5" />
            <h3 className="text-base font-bold text-ink">Vendor payments</h3>
          </div>
          <p className="mt-1 text-sm text-muted">Paid to {vendorName}. Not linked to a project.</p>
        </div>
        {canRecord ? (
          <Button type="button" onClick={openForm} disabled={recordOffices.length === 0} icon={<Plus className="size-4" />}>
            Record payment
          </Button>
        ) : null}
      </div>

      {payments.initialLoading ? (
        <KpiCardSkeleton />
      ) : (
        <div className="max-w-sm">
          <KpiCard
            icon={<DollarSign className="size-5" />}
            tone="forest"
            value={money(paid)}
            label="Paid to this vendor"
            hint="Not linked to a project"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Select
          size="sm"
          aria-label="Payment method"
          className="w-full sm:w-52"
          value={method}
          onChange={(event) => setMethod(event.target.value)}
        >
          <option value="">Method: All</option>
          {PAYMENT_METHODS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </Select>
        {visibleOffices.length > 1 ? (
          <Select
            size="sm"
            aria-label="Office"
            className="w-full sm:w-52"
            value={officeId}
            onChange={(event) => setOfficeId(event.target.value)}
          >
            <option value="">Office: All</option>
            {visibleOffices.map((office) => (
              <option key={office.id} value={office.id}>
                {office.name}
              </option>
            ))}
          </Select>
        ) : null}
        <Input
          size="sm"
          className="w-full sm:ml-auto sm:max-w-xs"
          leadingIcon={<Search className="size-4" />}
          aria-label="Search vendor payments"
          placeholder="Search description or bill"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {canRecord && recordOffices.length === 0 ? (
        <p className="text-sm text-muted">This vendor has no office you can record payments for.</p>
      ) : null}
      {payments.error ? <Alert variant="error">{payments.error}</Alert> : null}
      {formError && !open ? <Alert variant="error">{formError}</Alert> : null}

      <DataTable
        columns={columns}
        data={payments.items}
        getRowId={(payment) => payment._id}
        loading={payments.initialLoading}
        pagination={payments.pagination}
        emptyIcon={<Store className="size-5" />}
        emptyMessage={
          filtered
            ? 'No payments match this filter.'
            : 'No payments recorded for this vendor yet.'
        }
      />

      <Drawer
        open={open}
        onClose={closeForm}
        icon={<Receipt className="size-5" />}
        title={correcting ? 'Re-record payment' : 'Record payment'}
        description={`Payment to ${vendorName}. This is not tied to a project. To correct later, void & re-record.`}
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={closeForm}>
              Cancel
            </Button>
            <Button type="submit" form="vendor-record-payment-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : correcting ? 'Save corrected payment' : 'Save payment'}
            </Button>
          </>
        }
      >
        <form id="vendor-record-payment-form" className="space-y-3" onSubmit={onSubmit}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          {correcting ? (
            <Alert variant="info" persistent>
              The original row is removed. This creates a new payment record.
            </Alert>
          ) : null}
          <Field label="Office" htmlFor="vendor-payment-office" requiredMark>
            <Select
              leadingIcon={<MapPin className="size-4" />}
              id="vendor-payment-office"
              required
              value={form.locationId}
              onChange={(event) => setForm((current) => ({ ...current, locationId: event.target.value }))}
            >
              {drawerOffices.length === 0 ? <option value="">No office</option> : null}
              {drawerOffices.map((office) => (
                <option key={office.id} value={office.id}>
                  {office.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="What it was for" htmlFor="vendor-payment-for" requiredMark>
            <Input
              leadingIcon={<FileText className="size-4" />}
              id="vendor-payment-for"
              required
              maxLength={160}
              value={form.description}
              placeholder="Sod delivery, mulch, freight"
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>
          <Field label="Amount" htmlFor="vendor-payment-amount" requiredMark>
            <Input
              leadingIcon={<DollarSign className="size-4" />}
              id="vendor-payment-amount"
              type="number"
              min={0.01}
              step="0.01"
              required
              value={form.amount}
              onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
            />
          </Field>
          <Field label="Date paid" htmlFor="vendor-payment-date" requiredMark>
            <Input
              leadingIcon={<Calendar className="size-4" />}
              id="vendor-payment-date"
              type="date"
              required
              max={todayInput()}
              value={form.paidAt}
              onChange={(event) => setForm((current) => ({ ...current, paidAt: event.target.value }))}
            />
          </Field>
          <Field label="Payment method" htmlFor="vendor-payment-method" requiredMark>
            <Select
              id="vendor-payment-method"
              required
              value={form.method}
              onChange={(event) => setForm((current) => ({ ...current, method: event.target.value }))}
            >
              {PAYMENT_METHODS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bill / invoice no." htmlFor="vendor-payment-bill" hint="Optional">
            <Input
              leadingIcon={<Receipt className="size-4" />}
              id="vendor-payment-bill"
              maxLength={80}
              value={form.billNumber}
              placeholder="Enter bill or invoice number"
              onChange={(event) => setForm((current) => ({ ...current, billNumber: event.target.value }))}
            />
          </Field>
          <Field label="Note" htmlFor="vendor-payment-note">
            <Textarea
              leadingIcon={<FileText className="size-4" />}
              id="vendor-payment-note"
              maxLength={500}
              value={form.note}
              placeholder="Deposit, progress draw, final"
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        busy={saving}
        title="Void & re-record"
        description={
          voidTarget
            ? `${money(voidTarget.amount)} on ${formatDate(paidAtInput(voidTarget.paidAt))} will be voided.`
            : undefined
        }
        confirmLabel="Void & re-record"
        busyLabel="Voiding…"
        onClose={() => {
          if (!saving) setVoidTarget(null)
        }}
        onConfirm={() => voidTarget && void voidAndRerecord(voidTarget)}
      />
    </Stack>
  )
}
