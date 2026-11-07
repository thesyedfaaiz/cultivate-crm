import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Plus, Search, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  FormErrorAlert,
  Input,
  KpiCard,
  KpiGrid,
  Modal,
  PageHeader,
  Select,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormErrors } from '../../hooks/useFormErrors'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  clientLocationName,
  emptyClientForm,
  formatClientAddress,
  formToPayload,
  type ClientFormValues,
  type ClientRecord,
  type ClientSummary,
} from '../../types/client'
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

export function ClientsPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const locations = useAuthStore((state) => state.locations)
  const canCreate = hasPermission('clients.create')
  const canView = hasPermission('clients.view')

  const [clients, setClients] = useState<ClientRecord[]>([])
  const [summary, setSummary] = useState<ClientSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const createErrors = useFormErrors({
    aliases: {
      addressLine1: ['address.line1', 'address'],
      addressLine2: 'address.line2',
      city: 'address.city',
      state: 'address.state',
      postalCode: 'address.postalCode',
    },
  })
  const [modalOpen, setModalOpen] = useState(false)
  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [form, setForm] = useState<ClientFormValues>(emptyClientForm(locations[0]?.id ?? ''))

  async function load() {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (q.trim()) params.set('q', q.trim())
      if (typeFilter) params.set('type', typeFilter)
      if (statusFilter) params.set('status', statusFilter)
      if (locationFilter) params.set('locationId', locationFilter)

      const [listRes, summaryRes] = await Promise.all([
        api.get<{ success: boolean; data: ClientRecord[] }>(
          `/clients${params.toString() ? `?${params}` : ''}`,
        ),
        api.get<{ success: boolean; data: ClientSummary }>('/clients/summary'),
      ])
      setClients(listRes.data.data)
      setSummary(summaryRes.data.data)
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [typeFilter, statusFilter, locationFilter])

  function openCreateModal() {
    setForm(emptyClientForm(locations[0]?.id ?? ''))
    createErrors.clear()
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    createErrors.clear()
    try {
      await api.post('/clients', formToPayload(form))
      setModalOpen(false)
      await load()
    } catch (err) {
      createErrors.capture(err)
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<ClientRecord>> = useMemo(
    () => [
      {
        id: 'name',
        header: 'Client',
        cell: (client) => (
          <div>
            <strong className="text-ink">{client.name}</strong>
            <div className="text-sm text-muted">{client.email || client.phone || 'No contact yet'}</div>
          </div>
        ),
      },
      {
        id: 'type',
        header: 'Type',
        cell: (client) => (
          <Badge variant={typeBadgeVariant(client.type)}>
            {CLIENT_TYPE_OPTIONS.find((item) => item.value === client.type)?.label ?? client.type}
          </Badge>
        ),
        className: 'w-36',
      },
      {
        id: 'location',
        header: 'Location',
        cell: (client) => clientLocationName(client),
      },
      {
        id: 'address',
        header: 'Address',
        cell: (client) => formatClientAddress(client.address),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (client) => (
          <Badge variant={statusBadgeVariant(client.status)}>
            {CLIENT_STATUS_OPTIONS.find((item) => item.value === client.status)?.label ??
              client.status}
          </Badge>
        ),
        className: 'w-28',
      },
    ],
    [],
  )

  if (!canView) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.clients]}
          title="Clients"
          description="You do not have permission to view clients."
        />
      </Stack>
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.clients]}
        title="Client Profiles"
        description="The hub for every relationship — quotes, contracts, projects, and payments attach here."
        actions={
          canCreate ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Add client
            </Button>
          ) : null
        }
      />

      <KpiGrid className="xl:grid-cols-4">
        <KpiCard
          label="Total clients"
          value={summary?.total ?? clients.length}
          icon={<Users className="size-5" />}
          tone="forest"
        />
        <KpiCard
          label="Residential"
          value={summary?.byType?.residential ?? 0}
          icon={<Building2 className="size-5" />}
          tone="gold"
        />
        <KpiCard
          label="Commercial"
          value={summary?.byType?.commercial ?? 0}
          icon={<Building2 className="size-5" />}
          tone="blue"
        />
        <KpiCard
          label="Prospects"
          value={summary?.byStatus?.prospect ?? 0}
          icon={<Users className="size-5" />}
          tone="orange"
        />
      </KpiGrid>

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        toolbar={
          <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <strong className="text-sm font-bold text-ink">Directory</strong>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input
                  className="pl-9"
                  placeholder="Search name, email, phone, city…"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void load()
                  }}
                />
              </div>
              <Select
                className="w-auto min-w-36"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                aria-label="Filter by type"
              >
                <option value="">All types</option>
                {CLIENT_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Select
                className="w-auto min-w-36"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                {CLIENT_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
              <Select
                className="w-auto min-w-40"
                value={locationFilter}
                onChange={(event) => setLocationFilter(event.target.value)}
                aria-label="Filter by location"
              >
                <option value="">All locations</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </Select>
              <Button type="button" variant="outline" onClick={() => void load()}>
                Search
              </Button>
            </div>
          </div>
        }
        columns={columns}
        data={clients}
        getRowId={(client) => client._id}
        loading={loading}
        emptyMessage="No clients yet. Add your first client to start the CRM thread."
        onRowClick={(client) => navigate(`/app/clients/${client._id}`)}
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Add client"
        description="Create the hub record everything else will attach to."
        size="lg"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-create-form" disabled={saving}>
              {saving ? 'Saving…' : 'Create client'}
            </Button>
          </>
        }
      >
        <form id="client-create-form" onSubmit={onSubmit}>
          <FormErrorAlert message={createErrors.formError} className="mb-4" />
          <ClientFormFields
            form={form}
            locations={locations}
            onChange={setForm}
            errorFor={createErrors.errorFor}
            clearField={createErrors.clearField}
          />
        </form>
      </Modal>
    </Stack>
  )
}
