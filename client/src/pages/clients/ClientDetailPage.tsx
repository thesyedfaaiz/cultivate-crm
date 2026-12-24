import { useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Wallet,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Users,
} from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  EmptyState,
  FormErrorAlert,
  Drawer,
  PageHeader,
  Panel,
  SectionCard,
  RecordSkeleton,
  Stack,
  TableName,
  Tabs,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormDirty } from '../../hooks/useFormDirty'
import { formatPhone } from '../../lib/phone'
import { useFormErrors } from '../../hooks/useFormErrors'
import { usePagedList } from '../../hooks/usePagedList'
import { tabCountFromPagedList } from '../../lib/tabCount'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { clientsService, paymentsService, projectsService, quotesService } from '../../services'
import type { PaymentPage } from '../../services/payments.types'
import type { ClientDocumentRecord } from '../../types/document'
import type { PaymentRecord } from '../../types/payment'
import { ClientDocumentsTab } from './ClientDocumentsTab'
import { ClientPortalAccessPanel } from './ClientPortalAccessPanel'
import { ClientPaymentsTab } from './ClientPaymentsTab'
import { useAuthStore } from '../../store/authStore'
import {
  CLIENT_SOURCE_OPTIONS,
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  clientLocationName,
  clientLocationRefs,
  clientToForm,
  formatClientAddress,
  formatClientBirthday,
  formToPayload,
  type ClientFormValues,
  type ClientRecord,
} from '../../types/client'
import { money as projectMoney, type ProjectRecord } from '../../types/project'
import { money, quoteStatusLabel, quoteStatusVariant, type QuoteRecord } from '../../types/quote'
import { ClientFormFields } from './ClientFormFields'

function unassignedQuoteCopy(allTotal: number | null, showing: number) {
  if (allTotal === 0) {
    return {
      description: 'Create a quote to price work for this client.',
      empty: 'No quotes yet.',
    }
  }
  if (allTotal != null && allTotal > 0 && showing === 0) {
    return {
      description: 'Open a project to see the quote it was built from.',
      empty: 'Every quote for this client is already on a project.',
    }
  }
  if (showing > 0) {
    return {
      description: 'These quotes are not on a project yet.',
      empty: 'No quotes yet.',
    }
  }
  return {
    description: 'Quotes that are not on a project yet.',
    empty: 'No quotes yet.',
  }
}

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
  const canManagePortal = hasPermission('clients.portal_invite')
  const canViewPayments = hasPermission('payments.view')
  const canRecordPayments = hasPermission('payments.record')
  const canCreateQuote = hasPermission('quotes.create')
  const canViewQuotes = hasPermission('quotes.view')
  const canEditQuote = hasPermission('quotes.update')
  const canViewProjects = hasPermission('projects.view')
  const canViewCosts = hasPermission('costs.view') || hasPermission('costs.manage')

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
  const { dirty: clientDirty, syncBaseline: syncClientBaseline } = useFormDirty(form)
  const quotes = usePagedList<QuoteRecord>({
    enabled: Boolean(clientId) && canViewQuotes,
    filters: { clientId, unassigned: true },
    load: (paging) => quotesService.list({ clientId, unassigned: true, ...paging }),
  })
  const projects = usePagedList<ProjectRecord>({
    enabled: Boolean(clientId) && canViewProjects,
    filters: { clientId },
    load: (paging) => projectsService.list({ clientId, ...paging }),
  })
  const payments = usePagedList<PaymentRecord, PaymentPage>({
    enabled: Boolean(clientId) && canViewPayments,
    filters: { clientId },
    load: (paging) => paymentsService.list({ clientId, ...paging }),
  })
  const documents = usePagedList<ClientDocumentRecord>({
    enabled: Boolean(clientId),
    filters: { clientId, unassigned: true },
    load: (paging) => clientsService.listDocuments(clientId, { ...paging, unassigned: true }),
  })
  const [quoteTotal, setQuoteTotal] = useState<number | null>(null)
  const [fileTotal, setFileTotal] = useState<number | null>(null)
  useEffect(() => {
    if (!clientId || !canViewQuotes) return
    let cancelled = false
    void quotesService
      .list({ clientId, page: 1, pageSize: 1 })
      .then((page) => {
        if (!cancelled) setQuoteTotal(page.total)
      })
      .catch(() => {
        if (!cancelled) setQuoteTotal(null)
      })
    return () => {
      cancelled = true
    }
  }, [clientId, canViewQuotes, quotes.total])
  useEffect(() => {
    if (!clientId) return
    let cancelled = false
    void clientsService
      .listDocuments(clientId, { page: 1, pageSize: 1 })
      .then((page) => {
        if (!cancelled) setFileTotal(page.total)
      })
      .catch(() => {
        if (!cancelled) setFileTotal(null)
      })
    return () => {
      cancelled = true
    }
  }, [clientId, documents.total])
  async function load() {
    setLoading(true)
    try {
      const data = await clientsService.get(clientId)
      setClient(data)
      setForm(clientToForm(data))
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
      setClient(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [clientId])

  const hubTabs = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="size-4" /> },
    ...(canViewProjects
      ? [
          {
            id: 'projects',
            label: 'Projects',
            count: tabCountFromPagedList(projects),
            icon: <FolderKanban className="size-4" />,
          },
        ]
      : []),
    {
      id: 'payments',
      label: 'Payments',
      count: tabCountFromPagedList({ ...payments, enabled: canViewPayments }),
      icon: <Wallet className="size-4" />,
    },
  ]

  const quoteColumns: Array<DataTableColumn<QuoteRecord>> = [
    {
      id: 'number',
      header: 'Quote',
      cell: (quote) => <TableName name={quote.quoteNumber} description={quote.title} />,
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
      cell: (quote) => (
        <Badge variant={quoteStatusVariant(quote.status)}>{quoteStatusLabel(quote.status)}</Badge>
      ),
      className: 'w-36',
    },
    createdAtColumn<QuoteRecord>(),
  ]

  const projectColumns: Array<DataTableColumn<ProjectRecord>> = [
    {
      id: 'number',
      header: 'Project',
      cell: (project) => <TableName name={project.projectNumber} description={project.title} />,
    },
    ...(canViewCosts
      ? [
          {
            id: 'budget',
            header: 'Expected cost',
            cell: (project: ProjectRecord) => projectMoney(project.budget),
            className: 'w-32',
          },
        ]
      : []),
    {
      id: 'status',
      header: 'Status',
      cell: (project) => <Badge variant="muted">{project.status}</Badge>,
      className: 'w-28',
    },
    createdAtColumn<ProjectRecord>(),
  ]

  async function onSave(event: FormEvent) {
    event.preventDefault()
    if (!form || !clientDirty) return
    setSaving(true)
    editErrors.clear()
    try {
      const data = await clientsService.update(clientId, formToPayload(form))
      const nextForm = clientToForm(data)
      setClient(data)
      setForm(nextForm)
      syncClientBaseline(nextForm)
      setEditOpen(false)
    } catch (err) {
      editErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading && !client) {
    return (
      <RecordSkeleton
        layout="detail"
        breadcrumbs={[crumb.crm, crumb.clients, crumb.here('Client')]}
        icon={<Users className="size-5" />}
        title="Client"
        description="Client profile, projects, and files."
      />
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
    <Stack className="cultivate-reveal gap-5">
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.clients, crumb.here(client.name)]}
          icon={<Users className="size-5" />}
          title={client.name}
          description={formatClientAddress(client.address)}
          onRefresh={() => {
            void load()
            quotes.reload()
            projects.reload()
            documents.reload()
            if (canViewPayments) payments.reload()
          }}
          refreshing={loading || quotes.loading || projects.loading || documents.loading}
          actions={
            canUpdate ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const nextForm = clientToForm(client)
                  setForm(nextForm)
                  syncClientBaseline(nextForm)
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
        <div className="grid w-full min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <SectionCard icon={<Mail />} title="Contact & address">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  {formatPhone(client.phone) || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Birthday</dt>
                <dd className="mt-1 text-sm text-ink">{formatClientBirthday(client.birthday)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Secondary phone
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatPhone(client.secondaryPhone) || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Branches</dt>
                <dd className="mt-1 text-sm text-ink">{clientLocationName(client)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Site / billing address
                </dt>
                <dd className="mt-1 text-sm text-ink">{formatClientAddress(client.address)}</dd>
              </div>
            </dl>
          </SectionCard>
          {canManagePortal ? <ClientPortalAccessPanel clientId={client._id} /> : null}

          <SectionCard icon={<FileText />} title="Notes">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted">
              {client.notes?.trim() || 'No notes yet.'}
            </p>
          </SectionCard>
          {canViewQuotes ? (
          <Stack className="gap-3 lg:col-span-2">
            <div className="cultivate-bar">
              <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
                <FileText className="size-5" />
                <div>
                  <h3 className="text-base font-bold text-ink">Quotes not on a project</h3>
                  <p className="text-sm text-muted">{unassignedQuoteCopy(quoteTotal, quotes.items.length).description}</p>
                </div>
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
              data={quotes.items}
              getRowId={(quote) => quote._id}
              loading={quotes.loading}
              pagination={quotes.pagination}
              emptyMessage={unassignedQuoteCopy(quoteTotal, quotes.items.length).empty}
              onRowClick={
                canCreateQuote || canEditQuote
                  ? (quote) => navigate(`/app/quotes/${quote._id}`)
                  : undefined
              }
            />
          </Stack>
          ) : null}
          <Stack className="gap-3 lg:col-span-2">
            <h3 className="text-base font-bold">Files not on a project</h3>
            <ClientDocumentsTab
              clientId={clientId}
              canUpdate={canUpdate}
              documents={documents}
              emptyMessage={
                fileTotal != null && fileTotal > 0
                  ? 'Files move onto a project once that project starts.'
                  : 'No files yet.'
              }
            />
          </Stack>
        </div>
      ) : null}

      {tab === 'projects' && canViewProjects ? (
        <Stack className="gap-3">
          <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
            <FolderKanban className="size-5" />
            <h3 className="text-base font-bold text-ink">Projects</h3>
          </div>
          <DataTable
            columns={projectColumns}
            data={projects.items}
            getRowId={(project) => project._id}
            loading={projects.loading}
            pagination={projects.pagination}
            emptyMessage="No projects for this client yet. Start one from a signed or active contract."
            onRowClick={(project) => navigate(`/app/projects/${project._id}`)}
          />
        </Stack>
      ) : null}
      {tab === 'payments' ? (
        canViewPayments ? (
          <ClientPaymentsTab clientId={clientId} canRecord={canRecordPayments} payments={payments} />
        ) : (
          <Panel>
            <EmptyState icon={<Wallet className="size-5" />}>
              Payment records are available to roles that can view payments.
            </EmptyState>
          </Panel>
        )
      ) : null}

      <Drawer
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        icon={<Users className="size-5" />}
        title="Edit client"
        description="Update the hub profile for this relationship."
        width="lg"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="client-edit-form"
              disabled={saving || !clientDirty}
              icon={<Check className="size-4" />}
            >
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
              locationNames={Object.fromEntries(
                client
                  ? clientLocationRefs(client).map((location) =>
                      typeof location === 'string'
                        ? [location, 'Current location']
                        : [location._id, location.name],
                    )
                  : [],
              )}
              onChange={setForm}
              errorFor={editErrors.errorFor}
              clearField={editErrors.clearField}
            />
          </form>
        ) : null}
      </Drawer>
    </Stack>
  )
}
