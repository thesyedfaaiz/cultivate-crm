import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Badge,
  Button,
  DataTable,
  Field,
  FormErrorAlert,
  Input,
  Modal,
  PageHeader,
  Panel,
  Select,
  Stack,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormErrors } from '../../hooks/useFormErrors'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  CONTRACT_STATUS_OPTIONS,
  contractClientName,
  contractQuoteLabel,
  money,
  type ChangeOrderRecord,
  type ContractRecord,
  type ContractStatus,
} from '../../types/contract'

function statusVariant(status: ContractRecord['status']) {
  switch (status) {
    case 'active':
      return 'success' as const
    case 'signed':
      return 'forest' as const
    case 'closed':
      return 'muted' as const
    default:
      return 'warning' as const
  }
}

function changeOrderVariant(status: ChangeOrderRecord['status']) {
  switch (status) {
    case 'approved':
      return 'success' as const
    case 'rejected':
      return 'danger' as const
    default:
      return 'warning' as const
  }
}

export function ContractDetailPage() {
  const { contractId = '' } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('contracts.manage')
  const canChangeOrders = hasPermission('change_orders.manage')
  const canStartProject = hasPermission('projects.manage')

  const [contract, setContract] = useState<ContractRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const formErrors = useFormErrors({
    aliases: {
      fileName: 'contractFileName',
      fileUrl: 'contractFileUrl',
    },
  })
  const coErrors = useFormErrors()
  const [coOpen, setCoOpen] = useState(false)
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(null)
  const [status, setStatus] = useState<ContractStatus>('draft')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [coForm, setCoForm] = useState({ description: '', value: '', reason: '' })

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ContractRecord }>(
        `/contracts/${contractId}`,
      )
      const next = data.data
      setContract(next)
      setStatus(next.status)
      setStartDate(next.startDate ? next.startDate.slice(0, 10) : '')
      setEndDate(next.endDate ? next.endDate.slice(0, 10) : '')
      setFileName(next.contractFileName ?? '')
      setFileUrl(next.contractFileUrl ?? '')
      setNotes(next.notes ?? '')
      setLoadError('')
      formErrors.clear()

      try {
        const projectsRes = await api.get<{ success: boolean; data: Array<{ _id: string }> }>(
          `/projects?contractId=${contractId}`,
        )
        setLinkedProjectId(projectsRes.data.data[0]?._id ?? null)
      } catch {
        setLinkedProjectId(null)
      }
    } catch (err) {
      setLoadError(getErrorMessage(err))
      setContract(null)
    } finally {
      setLoading(false)
    }
  }

  async function startProject() {
    if (!canStartProject) return
    setSaving(true)
    formErrors.clear()
    try {
      const { data } = await api.post<{ success: boolean; data: { _id: string } }>(
        '/projects/from-contract',
        { contractId },
      )
      navigate(`/app/projects/${data.data._id}`)
    } catch (err) {
      formErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    void load()
  }, [contractId])

  const changeOrderColumns: Array<DataTableColumn<ChangeOrderRecord>> = useMemo(
    () => [
      {
        id: 'description',
        header: 'Change',
        cell: (item) => (
          <div>
            <strong>{item.description}</strong>
            <div className="text-sm text-muted">{item.reason || '—'}</div>
          </div>
        ),
      },
      {
        id: 'value',
        header: 'Value',
        cell: (item) => (
          <span className={item.value < 0 ? 'text-danger' : 'text-forest-700 dark:text-forest-300'}>
            {item.value > 0 ? '+' : ''}
            {money(item.value)}
          </span>
        ),
        className: 'w-32',
      },
      {
        id: 'status',
        header: 'Status',
        cell: (item) => <Badge variant={changeOrderVariant(item.status)}>{item.status}</Badge>,
        className: 'w-28',
      },
      {
        id: 'date',
        header: 'Date',
        cell: (item) =>
          item.approvedAt
            ? new Date(item.approvedAt).toLocaleDateString()
            : item.createdAt
              ? new Date(item.createdAt).toLocaleDateString()
              : '—',
        className: 'w-32',
      },
    ],
    [],
  )

  async function saveContract(event: FormEvent) {
    event.preventDefault()
    if (!canManage) return
    setSaving(true)
    formErrors.clear()
    try {
      const { data } = await api.patch<{ success: boolean; data: ContractRecord }>(
        `/contracts/${contractId}`,
        {
          status,
          startDate: startDate || null,
          endDate: endDate || null,
          contractFileName: fileName.trim() || '',
          contractFileUrl: fileUrl.trim() || '',
          notes,
        },
      )
      setContract(data.data)
    } catch (err) {
      formErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  async function submitChangeOrder(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    coErrors.clear()
    try {
      const { data } = await api.post<{ success: boolean; data: ContractRecord }>(
        `/contracts/${contractId}/change-orders`,
        {
          description: coForm.description,
          value: Number(coForm.value),
          reason: coForm.reason || undefined,
        },
      )
      setContract(data.data)
      setCoOpen(false)
      setCoForm({ description: '', value: '', reason: '' })
    } catch (err) {
      coErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <PageHeader title="Contract" description="Loading…" />
  }

  if (!contract) {
    return (
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.contracts, crumb.here('Not found')]}
        title="Contract not found"
        description={loadError || 'This contract may have been removed.'}
      />
    )
  }

  const quoteId = typeof contract.quoteId === 'string' ? contract.quoteId : contract.quoteId._id

  return (
    <Stack className="gap-5">
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.contracts, crumb.here(contract.contractNumber)]}
          title={contract.title}
          description={`${contractClientName(contract)} · from ${contractQuoteLabel(contract)}`}
          actions={
            <div className="flex flex-wrap gap-2">
              {linkedProjectId ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => navigate(`/app/projects/${linkedProjectId}`)}
                >
                  Open project
                </Button>
              ) : canStartProject &&
                (contract.status === 'signed' || contract.status === 'active') ? (
                <Button type="button" variant="secondary" disabled={saving} onClick={() => void startProject()}>
                  Start project
                </Button>
              ) : null}
              {canChangeOrders && contract.status !== 'closed' ? (
                <Button
                  type="button"
                  onClick={() => {
                    coErrors.clear()
                    setCoOpen(true)
                  }}
                >
                  <Plus className="size-4" />
                  Add change order
                </Button>
              ) : null}
            </div>
          }
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant={statusVariant(contract.status)}>
            {CONTRACT_STATUS_OPTIONS.find((item) => item.value === contract.status)?.label}
          </Badge>
          <Badge variant="forest">{contract.contractNumber}</Badge>
          <Badge variant="muted">Original {money(contract.originalValue)}</Badge>
          <Badge variant="gold">Current {money(contract.currentValue)}</Badge>
        </div>
      </div>

      <FormErrorAlert message={formErrors.formError} />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel>
          <form className="space-y-4" onSubmit={saveContract}>
            <h3 className="text-base font-bold">Contract details</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Status" htmlFor="contract-status" error={formErrors.errorFor('status')}>
                <Select
                  id="contract-status"
                  value={status}
                  disabled={!canManage}
                  onChange={(event) => {
                    formErrors.clearField('status')
                    setStatus(event.target.value as ContractStatus)
                  }}
                >
                  {CONTRACT_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Linked quote" htmlFor="linked-quote">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => navigate(`/app/quotes/${quoteId}`)}
                >
                  {contractQuoteLabel(contract)}
                </Button>
              </Field>
              <Field
                label="Start date"
                htmlFor="start-date"
                error={formErrors.errorFor('startDate')}
              >
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  disabled={!canManage}
                  onChange={(event) => {
                    formErrors.clearField('startDate')
                    setStartDate(event.target.value)
                  }}
                />
              </Field>
              <Field label="End date" htmlFor="end-date" error={formErrors.errorFor('endDate')}>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  disabled={!canManage}
                  onChange={(event) => {
                    formErrors.clearField('endDate')
                    setEndDate(event.target.value)
                  }}
                />
              </Field>
              <Field
                label="Signed file name"
                htmlFor="file-name"
                error={formErrors.errorFor('fileName', 'contractFileName')}
              >
                <Input
                  id="file-name"
                  value={fileName}
                  disabled={!canManage}
                  onChange={(event) => {
                    formErrors.clearField('fileName', 'contractFileName')
                    setFileName(event.target.value)
                  }}
                  placeholder="Signed-Contract.pdf"
                />
              </Field>
              <Field
                label="Signed file URL"
                htmlFor="file-url"
                error={formErrors.errorFor('fileUrl', 'contractFileUrl')}
                hint="Must be a full URL (https://…) or left blank."
              >
                <Input
                  id="file-url"
                  value={fileUrl}
                  disabled={!canManage}
                  onChange={(event) => {
                    formErrors.clearField('fileUrl', 'contractFileUrl')
                    setFileUrl(event.target.value)
                  }}
                  placeholder="https://…"
                />
              </Field>
            </div>
            <Field label="Notes" htmlFor="contract-notes" error={formErrors.errorFor('notes')}>
              <Textarea
                id="contract-notes"
                value={notes}
                disabled={!canManage}
                onChange={(event) => {
                  formErrors.clearField('notes')
                  setNotes(event.target.value)
                }}
              />
            </Field>
            {canManage ? (
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save contract'}
              </Button>
            ) : null}
          </form>
        </Panel>

        <Panel className="space-y-3">
          <h3 className="text-base font-bold">Value summary</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Original (from quote)</dt>
              <dd className="font-semibold">{money(contract.originalValue)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Approved change orders</dt>
              <dd className="font-semibold">
                {money(contract.currentValue - contract.originalValue)}
              </dd>
            </div>
            <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
              <dt className="font-bold">Current contract value</dt>
              <dd className="font-extrabold">{money(contract.currentValue)}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted">
            Pending change orders do not move the current value until approved.
          </p>
        </Panel>
      </div>

      <Stack className="gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold">Change orders</h3>
        </div>
        <DataTable
          columns={changeOrderColumns}
          data={contract.changeOrders ?? []}
          getRowId={(item) => item._id}
          emptyMessage="No change orders yet."
        />
      </Stack>

      <Modal
        open={coOpen}
        onClose={() => !saving && setCoOpen(false)}
        title="Add change order"
        description="Positive values add scope; negative values reduce it. Large changes may need approval."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setCoOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="change-order-form" disabled={saving}>
              {saving ? 'Saving…' : 'Submit change order'}
            </Button>
          </>
        }
      >
        <form id="change-order-form" className="space-y-4" onSubmit={submitChangeOrder}>
          <FormErrorAlert message={coErrors.formError} />
          <Field
            label="Description"
            htmlFor="co-description"
            requiredMark
            error={coErrors.errorFor('description')}
          >
            <Input
              id="co-description"
              required
              value={coForm.description}
              onChange={(event) => {
                coErrors.clearField('description')
                setCoForm({ ...coForm, description: event.target.value })
              }}
              placeholder="Added patio lighting"
            />
          </Field>
          <Field
            label="Value (+ / −)"
            htmlFor="co-value"
            requiredMark
            error={coErrors.errorFor('value')}
          >
            <Input
              id="co-value"
              type="number"
              step="0.01"
              required
              value={coForm.value}
              onChange={(event) => {
                coErrors.clearField('value')
                setCoForm({ ...coForm, value: event.target.value })
              }}
              placeholder="1500 or -500"
            />
          </Field>
          <Field label="Reason / note" htmlFor="co-reason" error={coErrors.errorFor('reason')}>
            <Textarea
              id="co-reason"
              value={coForm.reason}
              onChange={(event) => {
                coErrors.clearField('reason')
                setCoForm({ ...coForm, reason: event.target.value })
              }}
            />
          </Field>
        </form>
      </Modal>
    </Stack>
  )
}
