import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  FileText,
  FolderOpen,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  ScrollText,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  EmptyState,
  FormErrorAlert,
  Modal,
  PageHeader,
  Panel,
  Stack,
  Tabs,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormErrors } from '../../hooks/useFormErrors'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  CLIENT_SOURCE_OPTIONS,
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  clientLocationName,
  clientToForm,
  formatClientAddress,
  formToPayload,
  type ClientFormValues,
  type ClientRecord,
} from '../../types/client'
import { money as contractMoney, type ContractRecord } from '../../types/contract'
import { money as projectMoney, type ProjectRecord } from '../../types/project'
import { money, type QuoteRecord } from '../../types/quote'
import { ClientFormFields } from './ClientFormFields'

function typeBadgeVariant(type: ClientRecord['type']) {
  switch (type) {
    case 'commercial':
      return 'blue' as const
    case 'hoa':
      return 'purple' as const
    case 'estate':
      return 'gold' as const
    default:
      return 'forest' as const
  }
}

function statusBadgeVariant(status: ClientRecord['status']) {
  switch (status) {
    case 'prospect':
      return 'warning' as const
    case 'inactive':
      return 'muted' as const
    default:
      return 'success' as const
  }
}

export function ClientDetailPage() {
  const { clientId = '' } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const locations = useAuthStore((state) => state.locations)
  const canUpdate = hasPermission('clients.update')

  const [client, setClient] = useState<ClientRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const editErrors = useFormErrors({
    aliases: {
      addressLine1: ['address.line1', 'address'],
      addressLine2: 'address.line2',
      city: 'address.city',
      state: 'address.state',
      postalCode: 'address.postalCode',
    },
  })
  const [editOpen, setEditOpen] = useState(false)
  const [tab, setTab] = useState('overview')
  const [form, setForm] = useState<ClientFormValues | null>(null)
  const [quotes, setQuotes] = useState<QuoteRecord[]>([])
  const [quotesLoading, setQuotesLoading] = useState(false)
  const [contracts, setContracts] = useState<ContractRecord[]>([])
  const [contractsLoading, setContractsLoading] = useState(false)
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [projectsLoading, setProjectsLoading] = useState(false)
  const canCreateQuote = hasPermission('quotes.create')

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ClientRecord }>(
        `/clients/${clientId}`,
      )
      setClient(data.data)
      setForm(clientToForm(data.data))
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
      setClient(null)
    } finally {
      setLoading(false)
    }
  }

  async function loadQuotes() {
    setQuotesLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: QuoteRecord[] }>(
        `/quotes?clientId=${clientId}`,
      )
      setQuotes(data.data)
    } catch {
      setQuotes([])
    } finally {
      setQuotesLoading(false)
    }
  }

  async function loadContracts() {
    setContractsLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ContractRecord[] }>(
        `/contracts?clientId=${clientId}`,
      )
      setContracts(data.data)
    } catch {
      setContracts([])
    } finally {
      setContractsLoading(false)
    }
  }

  async function loadProjects() {
    setProjectsLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ProjectRecord[] }>(
        `/projects?clientId=${clientId}`,
      )
      setProjects(data.data)
    } catch {
      setProjects([])
    } finally {
      setProjectsLoading(false)
    }
  }

  useEffect(() => {
    void load()
    void loadQuotes()
    void loadContracts()
    void loadProjects()
  }, [clientId])

  const hubTabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'quotes', label: 'Quotes', count: quotes.length },
    { id: 'contracts', label: 'Contracts', count: contracts.length },
    { id: 'projects', label: 'Projects', count: projects.length },
    { id: 'payments', label: 'Payments', count: 0 },
    { id: 'documents', label: 'Documents', count: 0 },
  ]

  const quoteColumns: Array<DataTableColumn<QuoteRecord>> = [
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
      id: 'total',
      header: 'Total',
      cell: (quote) => money(quote.grandTotal),
      className: 'w-28',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (quote) => <Badge variant="muted">{quote.status}</Badge>,
      className: 'w-36',
    },
  ]

  const contractColumns: Array<DataTableColumn<ContractRecord>> = [
    {
      id: 'number',
      header: 'Contract',
      cell: (contract) => (
        <div>
          <strong>{contract.contractNumber}</strong>
          <div className="text-sm text-muted">{contract.title}</div>
        </div>
      ),
    },
    {
      id: 'value',
      header: 'Current value',
      cell: (contract) => contractMoney(contract.currentValue),
      className: 'w-32',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (contract) => <Badge variant="muted">{contract.status}</Badge>,
      className: 'w-28',
    },
  ]

  const projectColumns: Array<DataTableColumn<ProjectRecord>> = [
    {
      id: 'number',
      header: 'Project',
      cell: (project) => (
        <div>
          <strong>{project.projectNumber}</strong>
          <div className="text-sm text-muted">{project.title}</div>
        </div>
      ),
    },
    {
      id: 'budget',
      header: 'Budget',
      cell: (project) => projectMoney(project.budget),
      className: 'w-28',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (project) => <Badge variant="muted">{project.status}</Badge>,
      className: 'w-28',
    },
  ]

  async function onSave(event: FormEvent) {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    editErrors.clear()
    try {
      const { data } = await api.patch<{ success: boolean; data: ClientRecord }>(
        `/clients/${clientId}`,
        formToPayload(form),
      )
      setClient(data.data)
      setForm(clientToForm(data.data))
      setEditOpen(false)
    } catch (err) {
      editErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Stack className="gap-5">
        <PageHeader title="Client" description="Loading profile…" />
      </Stack>
    )
  }

  if (!client) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.clients, crumb.here('Not found')]}
          title="Client not found"
          description={error || 'This client may have been archived.'}
        />
      </Stack>
    )
  }

  return (
    <Stack className="gap-5">
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.clients, crumb.here(client.name)]}
          title={client.name}
          description={formatClientAddress(client.address)}
          actions={
            canUpdate ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setForm(clientToForm(client))
                  editErrors.clear()
                  setEditOpen(true)
                }}
              >
                <Pencil className="size-4" />
                Edit profile
              </Button>
            ) : null
          }
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge variant={typeBadgeVariant(client.type)}>
            {CLIENT_TYPE_OPTIONS.find((item) => item.value === client.type)?.label ?? client.type}
          </Badge>
          <Badge variant={statusBadgeVariant(client.status)}>
            {CLIENT_STATUS_OPTIONS.find((item) => item.value === client.status)?.label ??
              client.status}
          </Badge>
          <Badge variant="muted">
            {CLIENT_SOURCE_OPTIONS.find((item) => item.value === client.source)?.label ??
              client.source}
          </Badge>
          <Badge variant="forest" icon={<MapPin className="size-3" />}>
            {clientLocationName(client)}
          </Badge>
        </div>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      <Tabs items={hubTabs} value={tab} onChange={setTab} />

      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel>
            <h3 className="mb-4 text-base font-bold">Contact & address</h3>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Email</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm text-ink">
                  <Mail className="size-4 text-muted" />
                  {client.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Phone</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm text-ink">
                  <Phone className="size-4 text-muted" />
                  {client.phone || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Secondary phone
                </dt>
                <dd className="mt-1 text-sm text-ink">{client.secondaryPhone || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Location</dt>
                <dd className="mt-1 text-sm text-ink">{clientLocationName(client)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Site / billing address
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatClientAddress(client.address)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel>
            <h3 className="mb-4 text-base font-bold">Notes</h3>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted">
              {client.notes?.trim() || 'No notes yet.'}
            </p>
          </Panel>
        </div>
      ) : null}

      {tab === 'quotes' ? (
        <Stack className="gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
              <FileText className="size-5" />
              <h3 className="text-base font-bold text-ink">Quotes</h3>
            </div>
            {canCreateQuote ? (
              <Button
                type="button"
                size="sm"
                onClick={() => navigate(`/app/quotes/new?clientId=${client._id}`)}
              >
                <Plus className="size-4" />
                New quote
              </Button>
            ) : null}
          </div>
          <DataTable
            columns={quoteColumns}
            data={quotes}
            getRowId={(quote) => quote._id}
            loading={quotesLoading}
            emptyMessage="No quotes for this client yet."
            onRowClick={(quote) => navigate(`/app/quotes/${quote._id}`)}
          />
        </Stack>
      ) : null}
      {tab === 'contracts' ? (
        <Stack className="gap-3">
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <ScrollText className="size-5" />
            <h3 className="text-base font-bold text-ink">Contracts</h3>
          </div>
          <DataTable
            columns={contractColumns}
            data={contracts}
            getRowId={(contract) => contract._id}
            loading={contractsLoading}
            emptyMessage="No contracts for this client yet. Convert an approved or sent quote."
            onRowClick={(contract) => navigate(`/app/contracts/${contract._id}`)}
          />
        </Stack>
      ) : null}
      {tab === 'projects' ? (
        <Stack className="gap-3">
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <FolderOpen className="size-5" />
            <h3 className="text-base font-bold text-ink">Projects</h3>
          </div>
          <DataTable
            columns={projectColumns}
            data={projects}
            getRowId={(project) => project._id}
            loading={projectsLoading}
            emptyMessage="No projects for this client yet. Start one from a signed or active contract."
            onRowClick={(project) => navigate(`/app/projects/${project._id}`)}
          />
        </Stack>
      ) : null}
      {tab === 'payments' ? (
        <ComingHub
          icon={<Receipt className="size-5" />}
          title="Payments"
          body="Invoices, received, and outstanding balances will hang off this client record."
        />
      ) : null}
      {tab === 'documents' ? (
        <ComingHub
          icon={<FolderOpen className="size-5" />}
          title="Documents"
          body="Files, photos, and uploads for this relationship will live in this tab."
        />
      ) : null}

      <Modal
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title="Edit client"
        description="Update the hub profile for this relationship."
        size="lg"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-edit-form" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        {form ? (
          <form id="client-edit-form" onSubmit={onSave}>
            <FormErrorAlert message={editErrors.formError} className="mb-4" />
            <ClientFormFields
              form={form}
              locations={locations}
              onChange={setForm}
              errorFor={editErrors.errorFor}
              clearField={editErrors.clearField}
            />
          </form>
        ) : null}
      </Modal>
    </Stack>
  )
}

function ComingHub({
  icon,
  title,
  body,
}: {
  icon: ReactNode
  title: string
  body: string
}) {
  return (
    <Panel>
      <div className="mb-3 flex items-center gap-2 text-forest-700 dark:text-forest-300">
        {icon}
        <h3 className="text-base font-bold text-ink">{title}</h3>
      </div>
      <EmptyState className="border-0 bg-transparent px-0 py-8">{body}</EmptyState>
    </Panel>
  )
}
