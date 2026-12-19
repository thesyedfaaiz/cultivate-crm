import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Handshake, MapPin, Plus, Tag, ToggleLeft, Users, Wrench } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  PageHeader,
  PageKpis,
  SearchInput,
  Select,
  Stack,
  TableName,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { CATALOG_STATUSES, PARTNER_SPECIALTIES, catalogStatusLabel } from '../../lib/catalogLabels'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { partnerTradeLabel, partnerTypeFromRoles } from '../../lib/partnerTrades'
import { formatPhone } from '../../lib/phone'
import { catalogService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { PartnerRecord } from '../../types/catalog'

function roleLabel(partner: PartnerRecord) {
  const type = partnerTypeFromRoles(partner.roles)
  if (type === 'both') return 'Subcontractor · Designer'
  if (type === 'designer') return 'Designer'
  return 'Subcontractor'
}

export function PartnersPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('partners.manage')
  const canView = hasPermission('partners.view')
  const locations = useAuthStore((state) => state.locations)
  const [query, setQuery] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [specialtyFilter, setSpecialtyFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const narrowed = Boolean(
    query.trim() || locationFilter || typeFilter || specialtyFilter || statusFilter,
  )
  const partners = usePagedList<PartnerRecord>({
    enabled: canView,
    filters: { query, locationFilter, typeFilter, specialtyFilter, statusFilter },
    load: (paging) =>
      catalogService.listPartners({
        activeOnly: false,
        q: query,
        locationId: locationFilter,
        type: typeFilter,
        specialty: specialtyFilter,
        status: statusFilter,
        ...paging,
      }),
  })

  const kpis = useMemo(
    () => [
      {
        id: 'total',
        label: 'Partners',
        value: partners.total,
        icon: <Handshake className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: partners.counts.active ?? 0,
        icon: <ToggleLeft className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'services',
        label: 'With services',
        value: partners.counts.withServices ?? 0,
        icon: <Wrench className="size-5" />,
        tone: 'blue' as const,
      },
    ],
    [partners.counts.active, partners.counts.withServices, partners.total],
  )

  const columns: Array<DataTableColumn<PartnerRecord>> = [
    {
      id: 'name',
      header: 'Partner',
      className: 'w-[36%]',
      cell: (partner) => (
        <TableName
          name={partner.name}
          description={
            (partner.locations ?? []).map((office) => office.name).filter(Boolean).join(', ') ||
            partner.contactName ||
            formatPhone(partner.phone) ||
            '—'
          }
        />
      ),
    },
    {
      id: 'roles',
      header: 'Type',
      className: 'w-[18%]',
      cell: (partner) => <Badge variant="muted">{roleLabel(partner)}</Badge>,
    },
    {
      id: 'specialty',
      header: 'Specialty',
      className: 'w-[18%]',
      cell: (partner) =>
        partner.specialty ||
        (partner.trades?.length
          ? partner.trades.map((id) => partnerTradeLabel(id)).join(', ')
          : partnerTradeLabel(partner.trade)) ||
        '—',
    },
    {
      id: 'services',
      header: 'Services',
      className: 'w-24',
      cell: (partner) => partner.services.length,
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (partner) => {
        const status = partner.status ?? (partner.isActive ? 'active' : 'inactive')
        return (
          <Badge variant={status === 'active' ? 'forest' : status === 'prospect' ? 'warning' : 'cream'}>
            {catalogStatusLabel(status)}
          </Badge>
        )
      },
    },
    {
      ...createdAtColumn<PartnerRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  if (!canView) {
    return (
      <PageHeader
        title="Partners"
        description="You do not have permission to view partners."
      />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Partners')]}
        icon={<Handshake className="size-5" />}
        title="Partners"
        description="Subcontractors and designers, the services they offer, and the rate for each one."
        onRefresh={() => partners.reload()}
        refreshing={partners.loading}
        actions={
          canManage ? (
            <Button onClick={() => navigate('/app/partners/new')}>
              <Plus className="size-4" />
              Add partner
            </Button>
          ) : null
        }
      />
      <PageKpis loading={partners.initialLoading} items={kpis} />
      <div className="cultivate-filters">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search partners"
          className="min-w-0 sm:col-span-2 lg:min-w-[220px] lg:flex-1"
        />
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
        <Select
          leadingIcon={<Users className="size-4" />}
          className="w-full lg:w-auto lg:min-w-40"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          aria-label="Filter by type"
        >
          <option value="">All types</option>
          <option value="subcontractor">Subcontractor</option>
          <option value="designer">Designer</option>
          <option value="both">Subcontractor · Designer</option>
        </Select>
        <Select
          leadingIcon={<Wrench className="size-4" />}
          className="w-full lg:w-auto lg:min-w-40"
          value={specialtyFilter}
          onChange={(event) => setSpecialtyFilter(event.target.value)}
          aria-label="Filter by specialty"
        >
          <option value="">All specialties</option>
          {PARTNER_SPECIALTIES.map((specialty) => (
            <option key={specialty} value={specialty}>
              {specialty}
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
          {CATALOG_STATUSES.map((status) => (
            <option key={status.value} value={status.value}>
              {status.label}
            </option>
          ))}
        </Select>
      </div>
      {partners.error ? <Alert variant="error">{partners.error}</Alert> : null}
      <DataTable
        columns={columns}
        data={partners.items}
        getRowId={(partner) => partner._id}
        loading={partners.loading}
        pagination={partners.pagination}
        emptyIcon={<Handshake className="size-5" />}
        emptyMessage={
          narrowed
            ? 'No partners match these filters.'
            : 'No partners yet. Add a subcontractor or designer and the services they perform.'
        }
        onRowClick={canManage ? (partner) => navigate(`/app/partners/${partner._id}`) : undefined}
      />
    </Stack>
  )
}
