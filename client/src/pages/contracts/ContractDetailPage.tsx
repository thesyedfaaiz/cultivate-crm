import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  Calendar,
  Check,
  DollarSign,
  FileSignature,
  DraftingCompass,
  FileText,
  Link2,
  Plus,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DisabledHint,
  Field,
  FormErrorAlert,
  IconButton,
  Input,
  Drawer,
  PageHeader,
  SectionCard,
  RecordSkeleton,
  Tabs,
  Select,
  Stack,
  TableName,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { StoredFileLink } from '../../components/files/StoredFile'
import { useFormDirty } from '../../hooks/useFormDirty'
import { useFormErrors } from '../../hooks/useFormErrors'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { tabCountAsync, tabCountFromPagedList, tabCountStatic } from '../../lib/tabCount'
import {
  accessService,
  clientsService,
  contractsService,
  drawingsService,
  projectsService,
  quotesService,
} from '../../services'
import { ClientDocumentsTab } from '../clients/ClientDocumentsTab'
import { DrawingsPage } from '../drawings/DrawingsPage'
import { formatDate } from '../../lib/formatDate'
import type { ClientDocumentRecord } from '../../types/document'
import { useAuthStore } from '../../store/authStore'
import type { MemberRecord } from '../../types/auth'
import {
  CONTRACT_STATUS_OPTIONS,
  contractClientName,
  contractQuoteLabel,
  money,
  type ChangeOrderRecord,
  type ContractRecord,
  type ContractStatus,
} from '../../types/contract'

const DESIGN_REQUIRED =
  'Add at least one design on this contract before starting the project.'

function memberLabel(member: MemberRecord) {
  const person = member.userId
  const name = [person.firstName, person.lastName].filter(Boolean).join(' ')
  return name || person.email
}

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
  const user = useAuthStore((state) => state.user)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('contracts.manage')
  const canChangeOrders = hasPermission('change_orders.manage')
  const canStartProject = hasPermission('projects.manage')
  const canPickPeople = hasPermission('projects.assign') || hasPermission('users.view')
  const canEditDocuments = hasPermission('clients.update')
  const canDesign = hasPermission('drawings.view')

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
  const [fileTarget, setFileTarget] = useState<{ id: string; name: string } | null>(null)
  const [linkedProjectId, setLinkedProjectId] = useState<string | null>(null)
  const [startPmOpen, setStartPmOpen] = useState(false)
  const [startPmId, setStartPmId] = useState('')
  const [startPmError, setStartPmError] = useState('')
  const [people, setPeople] = useState<MemberRecord[]>([])
  const [peopleReady, setPeopleReady] = useState(false)
  const [designAvailable, setDesignAvailable] = useState<boolean | null>(null)
  const [designCount, setDesignCount] = useState<number | null>(null)
  const [designChecked, setDesignChecked] = useState(false)
  const [designTick, setDesignTick] = useState(0)
  const contractClientId = !contract
    ? ''
    : typeof contract.clientId === 'string'
      ? contract.clientId
      : contract.clientId._id
  const contractDocuments = usePagedList<ClientDocumentRecord>({
    enabled: Boolean(contractClientId),
    filters: { contractClientId, contractId },
    load: (paging) => clientsService.listDocuments(contractClientId, { ...paging, contractId }),
  })
  const [status, setStatus] = useState<ContractStatus>('draft')
  const [tab, setTab] = useState('overview')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const contractFileInput = useRef<HTMLInputElement>(null)
  const [notes, setNotes] = useState('')
  const [coForm, setCoForm] = useState({ description: '', value: '', reason: '' })
  const contractForm = useMemo(
    () => ({ status, startDate, endDate, fileName, fileUrl, notes }),
    [status, startDate, endDate, fileName, fileUrl, notes],
  )
  const { dirty: contractDirty, syncBaseline: syncContractBaseline } = useFormDirty(contractForm)

  async function load() {
    setLoading(true)
    try {
      const next = await contractsService.get(contractId)
      const nextStart = next.startDate ? next.startDate.slice(0, 10) : ''
      const nextEnd = next.endDate ? next.endDate.slice(0, 10) : ''
      const nextFileName = next.contractFileName ?? ''
      const nextFileUrl = next.contractFileUrl ?? ''
      const nextNotes = next.notes ?? ''
      setContract(next)
      setStatus(next.status)
      setStartDate(nextStart)
      setEndDate(nextEnd)
      setFileName(nextFileName)
      setFileUrl(nextFileUrl)
      setNotes(nextNotes)
      syncContractBaseline({
        status: next.status,
        startDate: nextStart,
        endDate: nextEnd,
        fileName: nextFileName,
        fileUrl: nextFileUrl,
        notes: nextNotes,
      })
      const quoteKey = typeof next.quoteId === 'string' ? next.quoteId : next.quoteId._id
      try {
        const quote = await quotesService.get(quoteKey)
        setDesignAvailable(typeof quote.designAvailable === 'boolean' ? quote.designAvailable : null)
      } catch {
        setDesignAvailable(null)
      }
      setLoadError('')
      formErrors.clear()

      try {
        const linked = await projectsService.list({ contractId, page: 1, pageSize: 1 })
        setLinkedProjectId(linked.items[0]?._id ?? null)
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

  const projectManagerOptions = useMemo(
    () =>
      people.filter((member) =>
        member.roleIds.some((role) => role.systemKey === 'project_manager'),
      ),
    [people],
  )

  useEffect(() => {
    if (!canStartProject || !canPickPeople) return
    let cancelled = false
    void accessService
      .listAssignees()
      .then((rows) => {
        if (cancelled) return
        setPeople(
          rows
            .filter((member) => member.status === 'active' && member.userId.status === 'active')
            .sort((a, b) => memberLabel(a).localeCompare(memberLabel(b))),
        )
        setPeopleReady(true)
      })
      .catch(() => {
        if (cancelled) return
        setPeople([])
        setPeopleReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [canStartProject, canPickPeople])

  function openStartProject() {
    if (!canStartProject || startReason) return
    const pms = people.filter((member) =>
      member.roleIds.some((role) => role.systemKey === 'project_manager'),
    )
    const defaultPm =
      user && pms.some((member) => member.userId._id === user.id) ? user.id : ''
    setStartPmId(defaultPm)
    setStartPmError('')
    setStartPmOpen(true)
  }

  async function confirmStartProject() {
    if (!canStartProject) return
    if (!startPmId) {
      setStartPmError('Choose a project manager')
      return
    }
    setSaving(true)
    setStartPmError('')
    formErrors.clear()
    try {
      const today = new Date()
      const start =
        startDate ||
        `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      const created = await projectsService.createFromContract({
        contractId,
        startDate: start,
        projectManagerUserId: startPmId,
      })
      setStartPmOpen(false)
      navigate(`/app/projects/${created._id}`)
    } catch (err) {
      formErrors.capture(err)
      setStartPmError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    setTab('overview')
    setDesignCount(null)
    setDesignChecked(false)
    void load()
  }, [contractId])

  useEffect(() => {
    if (!contract || contract._id !== contractId || !contractClientId || designAvailable !== true) return
    let cancelled = false
    setDesignChecked(false)
    void drawingsService
      .list({ contractId, page: 1, pageSize: 1 })
      .then((page) => {
        if (cancelled) return
        setDesignCount(page.total)
        setDesignChecked(true)
      })
      .catch(() => {
        if (cancelled) return
        setDesignCount(0)
        setDesignChecked(true)
      })
    return () => {
      cancelled = true
    }
  }, [contract, contractId, designAvailable, designTick])

  useEffect(() => {
    if ((designCount ?? 0) > 0 && formErrors.formError === DESIGN_REQUIRED) formErrors.clear()
  }, [designCount, formErrors.formError, formErrors.clear])

  const changeOrderColumns: Array<DataTableColumn<ChangeOrderRecord>> = useMemo(
    () => [
      {
        id: 'description',
        header: 'Change',
        cell: (item) => <TableName name={item.description} description={item.reason || '—'} />,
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
      createdAtColumn<ChangeOrderRecord>(),
    ],
    [],
  )

  async function saveContract(event: FormEvent) {
    event.preventDefault()
    if (!canManage || !contractDirty) return
    setSaving(true)
    formErrors.clear()
    try {
      const saved = await contractsService.update(contractId, {
        status,
        startDate: startDate || null,
        endDate: endDate || null,
        contractFileName: fileName.trim() || '',
        contractFileUrl: fileUrl.trim() || '',
        notes,
      })
      setContract(saved)
      syncContractBaseline({
        status: saved.status,
        startDate: saved.startDate ? saved.startDate.slice(0, 10) : '',
        endDate: saved.endDate ? saved.endDate.slice(0, 10) : '',
        fileName: saved.contractFileName ?? '',
        fileUrl: saved.contractFileUrl ?? '',
        notes: saved.notes ?? '',
      })
    } catch (err) {
      formErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  async function uploadContractFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !canManage) return
    setSaving(true)
    formErrors.clear()
    try {
      setContract(await contractsService.addFile(contractId, file))
      contractDocuments.reload()
    } catch (err) {
      formErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  async function removeContractFile(fileId: string) {
    if (!canManage) return
    setSaving(true)
    formErrors.clear()
    try {
      setContract(await contractsService.removeFile(contractId, fileId))
      contractDocuments.reload()
    } catch (err) {
      formErrors.capture(err)
    } finally {
      setFileTarget(null)
      setSaving(false)
    }
  }

  async function submitChangeOrder(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    coErrors.clear()
    try {
      setContract(
        await contractsService.addChangeOrder(contractId, {
          description: coForm.description,
          value: Number(coForm.value),
          reason: coForm.reason || undefined,
        }),
      )
      setCoOpen(false)
      setCoForm({ description: '', value: '', reason: '' })
    } catch (err) {
      coErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !contract) {
    return (
      <RecordSkeleton
        layout="detail"
        breadcrumbs={[crumb.crm, crumb.contracts, crumb.here('Contract')]}
        icon={<FileSignature className="size-5" />}
        title="Contract"
        description="Contract overview, files, and change orders."
      />
    )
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
  const startReason =
    designAvailable === true && !designChecked
      ? 'Checking design on this contract.'
      : designAvailable === true && designCount === 0
        ? DESIGN_REQUIRED
        : null

  return (
    <Stack className="cultivate-reveal gap-5">
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.contracts, crumb.here(contract.contractNumber)]}
          icon={<FileSignature className="size-5" />}
          title={contract.title}
          description={`${contractClientName(contract)} · from ${contractQuoteLabel(contract)}`}
          onRefresh={() => {
            void load()
            contractDocuments.reload()
            setDesignTick((value) => value + 1)
          }}
          refreshing={loading}
          actions={
            <>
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
                <DisabledHint reason={saving ? null : startReason}>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving || Boolean(startReason)}
                    onClick={() => openStartProject()}
                  >
                    Start project
                  </Button>
                </DisabledHint>
              ) : null}
            </>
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
      {startReason ? (
        <Alert variant="warning" persistent>
          {startReason}
        </Alert>
      ) : designAvailable === true && (designCount ?? 0) > 0 ? (
        <Alert variant="success" persistent>
          Design is on this contract. Starting the project keeps it on the project design tab.
        </Alert>
      ) : designAvailable === false ? (
        <Alert persistent>
          This quote prices new design work. The project starts with that design stage.
        </Alert>
      ) : null}

      <Tabs
        items={[
          { id: 'overview', label: 'Overview', icon: <FileText className="size-4" /> },
          {
            id: 'change-orders',
            label: 'Change orders',
            count: tabCountStatic(contract.changeOrders?.length ?? 0),
            icon: <ArrowLeftRight className="size-4" />,
          },
          ...(canDesign
            ? [
                {
                  id: 'design',
                  label: 'Design',
                  count: tabCountAsync(
                    designAvailable === true,
                    designChecked,
                    designCount,
                  ),
                  icon: <DraftingCompass className="size-4" />,
                },
              ]
            : []),
          {
            id: 'files',
            label: 'Documents',
            count: tabCountFromPagedList(contractDocuments),
            icon: <Upload className="size-4" />,
          },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'overview' ? (
      <div className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <SectionCard icon={<FileSignature />} title="Contract details">
          <form className="space-y-4" onSubmit={saveContract}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Status" htmlFor="contract-status" error={formErrors.errorFor('status')}>
                <Select
                  leadingIcon={<Tag className="size-4" />}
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
                  icon={<Link2 className="size-4" />}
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
                  leadingIcon={<Calendar className="size-4" />}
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
                  leadingIcon={<Calendar className="size-4" />}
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
                  leadingIcon={<FileText className="size-4" />}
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
                  leadingIcon={<Link2 className="size-4" />}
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
              <div className="sm:col-span-2 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-ink">Contract files</span>
                  {canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      icon={<Upload className="size-4" />}
                      onClick={() => contractFileInput.current?.click()}
                    >
                      Upload file
                    </Button>
                  ) : null}
                </div>
                <input
                  ref={contractFileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  onChange={(event) => void uploadContractFile(event)}
                />
                {(contract.files ?? []).length === 0 ? (
                  <p className="text-sm text-muted">No files uploaded. A signed-file link above still works.</p>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] gap-3 px-1 text-sm font-semibold text-muted">
                      <span>Name</span>
                      <span>Created</span>
                      <span />
                    </div>
                    <ul className="space-y-2">
                      {(contract.files ?? []).map((file) => (
                        <li
                          key={file._id}
                          className="grid grid-cols-[minmax(0,1fr)_8.5rem_auto] items-center gap-3"
                        >
                          <StoredFileLink fileId={file.fileId} name={file.name} />
                          <span className="text-sm text-muted">{formatDate(file.createdAt)}</span>
                          {canManage ? (
                            <IconButton
                              aria-label={`Remove ${file.name}`}
                              tone="danger"
                              onClick={() => setFileTarget({ id: file._id, name: file.name })}
                            >
                              <Trash2 className="size-3.5" />
                            </IconButton>
                          ) : (
                            <span />
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
            <Field label="Notes" htmlFor="contract-notes" error={formErrors.errorFor('notes')}>
              <Textarea
                leadingIcon={<FileText className="size-4" />}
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
              <Button
                type="submit"
                disabled={saving || !contractDirty}
                icon={<Check className="size-4" />}
              >
                {saving ? 'Saving…' : 'Save contract'}
              </Button>
            ) : null}
          </form>
        </SectionCard>

        <SectionCard icon={<DollarSign />} title="Value summary" bodyClassName="space-y-3">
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
            <div className="flex justify-between gap-3 border-t border-line pt-2 text-base dark:border-white/10">
              <dt className="font-bold">Current contract value</dt>
              <dd className="font-extrabold">{money(contract.currentValue)}</dd>
            </div>
          </dl>
          <p className="text-xs text-muted">
            Pending change orders do not move the current value until approved.
          </p>
        </SectionCard>
      </div>
      ) : null}

      {tab === 'change-orders' ? (
      <Stack className="gap-3">
        <div className="cultivate-bar">
          <h3 className="text-base font-bold">Change orders</h3>
          {canChangeOrders && contract.status !== 'closed' ? (
            <Button
              type="button"
              size="sm"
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
        <DataTable
          columns={changeOrderColumns}
          data={[...(contract.changeOrders ?? [])].sort((a, b) =>
            String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
          )}
          getRowId={(item) => item._id}
          emptyMessage="No change orders yet."
        />
      </Stack>
      ) : null}

      {tab === 'design' && canDesign ? (
        <DrawingsPage fixedContractId={contractId} onListChange={() => setDesignTick((v) => v + 1)} />
      ) : null}

      {tab === 'files' && contractClientId ? (
        <ClientDocumentsTab
          clientId={contractClientId}
          canUpdate={canEditDocuments}
          documents={contractDocuments}
          contractId={contractId}
          defaultCategory="general"
          emptyMessage="General notes and links for this contract. Signed contract files are on the overview."
        />
      ) : null}

      <Drawer
        open={coOpen}
        onClose={() => !saving && setCoOpen(false)}
        icon={<ArrowLeftRight className="size-5" />}
        title="Add change order"
        description="Positive values add scope; negative values reduce it. Large changes may need approval."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setCoOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="change-order-form" disabled={saving} icon={<Check className="size-4" />}>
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
              leadingIcon={<FileText className="size-4" />}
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
              leadingIcon={<DollarSign className="size-4" />}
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
              leadingIcon={<FileText className="size-4" />}
              id="co-reason"
              value={coForm.reason}
              onChange={(event) => {
                coErrors.clearField('reason')
                setCoForm({ ...coForm, reason: event.target.value })
              }}
            />
          </Field>
        </form>
      </Drawer>

      <Drawer
        open={startPmOpen}
        onClose={() => {
          if (saving) return
          setStartPmOpen(false)
          setStartPmError('')
        }}
        title="Start project"
        description="Choose who will run this project."
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            void confirmStartProject()
          }}
        >
          {startPmError ? <Alert variant="error">{startPmError}</Alert> : null}
          <Field
            label="Project manager"
            htmlFor="start-project-manager"
            hint={
              peopleReady && projectManagerOptions.length === 0
                ? 'Invite a teammate with the Project Manager role before starting.'
                : undefined
            }
          >
            <Select
              leadingIcon={<Users className="size-4" />}
              id="start-project-manager"
              value={startPmId}
              disabled={saving || projectManagerOptions.length === 0}
              onChange={(event) => {
                setStartPmId(event.target.value)
                setStartPmError('')
              }}
            >
              <option value="">Select project manager</option>
              {projectManagerOptions.map((member) => (
                <option key={member.userId._id} value={member.userId._id}>
                  {memberLabel(member)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setStartPmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || !startPmId || projectManagerOptions.length === 0}
            >
              {saving ? 'Starting…' : 'Start project'}
            </Button>
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(fileTarget)}
        onClose={() => setFileTarget(null)}
        onConfirm={() => fileTarget && void removeContractFile(fileTarget.id)}
        icon={<Trash2 className="size-5" />}
        title="Remove file?"
        description={fileTarget ? `"${fileTarget.name}" will be detached from this contract.` : undefined}
        confirmLabel="Remove file"
        busyLabel="Removing…"
        busy={saving}
      >
        <p className="text-sm text-muted">You can upload the file again later.</p>
      </ConfirmDialog>
    </Stack>
  )
}
