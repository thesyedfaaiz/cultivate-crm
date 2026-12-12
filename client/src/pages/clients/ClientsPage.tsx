import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Check, MapPin, Plus, Search, Tag, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  FormErrorAlert,
  Input,
  Drawer,
  PageHeader,
  PageKpis,
  Select,
  Stack,
  TableName,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormErrors } from '../../hooks/useFormErrors'
import { usePagedList } from '../../hooks/usePagedList'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatPhone } from '../../lib/phone'
import { clientsService } from '../../services'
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

  const [summary, setSummary] = useState<ClientSummary | null>(null)
  const [saving, setSaving] = useState(false)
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
  const [draftQ, setDraftQ] = useState('')
  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [form, setForm] = useState<ClientFormValues>(emptyClientForm(locations[0]?.id ?? ''))

  const clients = usePagedList<ClientRecord>({
    enabled: canView,
    filters: { q, typeFilter, statusFilter, locationFilter },
    load: (paging) =>
      clientsService.list({
        q: q.trim(),
        type: typeFilter,
        status: statusFilter,
        locationId: locationFilter,
        ...paging,
      }),
  })

  useEffect(() => {
    if (!canView) return
    void clientsService
      .summary()
      .then(setSummary)
      .catch(() => setSummary(null))
  }, [canView])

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
      await clientsService.create(formToPayload(form))
      setModalOpen(false)
      clients.reset()
      const summaryData = await clientsService.summary()
      setSummary(summaryData)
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
        className: 'w-[26%]',
        cell: (client) => (
          <TableName
            name={client.name}
            description={client.email || formatPhone(client.phone) || 'No contact yet'}
          />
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
        className: 'w-32',
      },
      {
        id: 'location',
        header: 'Branches',
        className: 'w-[14%]',
        cell: (client) => (
          <TrimmedDescription className="mt-0" text={clientLocationName(client)} />
        ),
      },
      {
        id: 'address',
        header: 'Address',
        className: 'w-[22%]',
        cell: (client) => (
          <TrimmedDescription className="mt-0 text-ink" text={formatClientAddress(client.address)} />
        ),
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
      {
        ...createdAtColumn<ClientRecord>(),
        className: 'w-[7.5rem] whitespace-nowrap',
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
        icon={<Users className="size-5" />}
        title="Client Profiles"
        description="The hub for quotes, contracts, projects, and payments."
        onRefresh={() => {
          clients.reload()
          void clientsService.summary().then(setSummary).catch(() => setSummary(null))
        }}
        refreshing={clients.loading}
        actions={
          canCreate ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Add client
            </Button>
          ) : null
        }
      />

      <PageKpis
        loading={clients.initialLoading}
        items={[
          {
            id: 'total',
            label: 'Total clients',
            value: summary?.total ?? clients.total,
            icon: <Users className="size-5" />,
            tone: 'forest',
          },
          {
            id: 'residential',
            label: 'Residential',
            value: summary?.byType?.residential ?? 0,
            icon: <Building2 className="size-5" />,
            tone: 'gold',
          },
          {
            id: 'commercial',
            label: 'Commercial',
            value: summary?.byType?.commercial ?? 0,
            icon: <Building2 className="size-5" />,
            tone: 'blue',
          },
          {
            id: 'prospects',
            label: 'Prospects',
            value: summary?.byStatus?.prospect ?? 0,
            icon: <Users className="size-5" />,
            tone: 'orange',
          },
        ]}
      />

      {clients.error ? <Alert variant="error">{clients.error}</Alert> : null}

      <DataTable
        toolbar={
          <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="cultivate-filters">
              <div className="relative min-w-0 sm:col-span-2 lg:min-w-[220px] lg:flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input
                  className="pl-9"
                  placeholder="Search name, email, phone, city…"
                  value={draftQ}
                  onChange={(event) => setDraftQ(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      if (draftQ === q) clients.reload()
                      else setQ(draftQ)
                    }
                  }}
                />
              </div>
              <Select
                leadingIcon={<Users className="size-4" />}
                className="w-full lg:w-auto lg:min-w-36"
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
                leadingIcon={<Tag className="size-4" />}
                className="w-full lg:w-auto lg:min-w-36"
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
                leadingIcon={<MapPin className="size-4" />}
                className="w-full lg:w-auto lg:min-w-40"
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
              <Button
                type="button"
                variant="outline"
                className="w-full lg:w-auto"
                onClick={() => {
                  if (draftQ === q) clients.reload()
                  else setQ(draftQ)
                }}
              >
                Search
              </Button>
            </div>
          </div>
        }
        columns={columns}
        data={clients.items}
        getRowId={(client) => client._id}
        loading={clients.loading}
        pagination={clients.pagination}
        emptyIcon={<Users className="size-5" />}
        emptyMessage="No clients yet. Add your first client to start the CRM thread."
        onRowClick={(client) => navigate(`/app/clients/${client._id}`)}
      />

      <Drawer
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        icon={<Users className="size-5" />}
        title="Add client"
        description="Create the hub record everything else will attach to."
        width="lg"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-create-form" disabled={saving} icon={<Check className="size-4" />}>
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
      </Drawer>
    </Stack>
  )
}
