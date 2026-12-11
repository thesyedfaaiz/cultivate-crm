import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin, Plus, Store, ToggleLeft, Truck } from 'lucide-react'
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
import { catalogStatusLabel } from '../../lib/catalogLabels'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { catalogService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { VendorRecord } from '../../types/catalog'
import { money } from '../../types/quote'

export function VendorsPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('vendors.manage')
  const canView = hasPermission('vendors.view')
  const locations = useAuthStore((state) => state.locations)
  const [query, setQuery] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const vendors = usePagedList<VendorRecord>({
    enabled: canView,
    filters: { query, locationFilter },
    load: (paging) =>
      catalogService.listVendors({
        activeOnly: false,
        q: query,
        locationId: locationFilter,
        ...paging,
      }),
  })

  const kpis = useMemo(
    () => [
      {
        id: 'total',
        label: 'Vendors',
        value: vendors.total,
        icon: <Store className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: vendors.counts.active ?? 0,
        icon: <ToggleLeft className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'rates',
        label: 'With rates',
        value: vendors.counts.withRates ?? 0,
        icon: <Truck className="size-5" />,
        tone: 'blue' as const,
      },
    ],
    [vendors.counts.active, vendors.counts.withRates, vendors.total],
  )

  const columns: Array<DataTableColumn<VendorRecord>> = [
    {
      id: 'name',
      header: 'Vendor',
      className: 'w-[40%]',
      cell: (vendor) => (
        <TableName
          name={vendor.name}
          description={
            (vendor.locations ?? []).map((office) => office.name).filter(Boolean).join(', ') ||
            vendor.contactName ||
            '—'
          }
        />
      ),
    },
    {
      id: 'category',
      header: 'Category',
      className: 'w-[18%]',
      cell: (vendor) => (vendor.categories ?? []).join(', ') || '—',
    },
    {
      id: 'rates',
      header: 'Rates',
      className: 'w-20',
      cell: (vendor) => vendor.materials.length,
    },
    {
      id: 'freight',
      header: 'Delivery',
      className: 'w-28 whitespace-nowrap',
      cell: (vendor) => (vendor.freightAmount > 0 ? money(vendor.freightAmount) : '—'),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (vendor) => {
        const status = vendor.status ?? (vendor.isActive ? 'active' : 'inactive')
        return (
          <Badge variant={status === 'active' ? 'forest' : status === 'prospect' ? 'warning' : 'cream'}>
            {catalogStatusLabel(status)}
          </Badge>
        )
      },
    },
    {
      ...createdAtColumn<VendorRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  if (!canView) {
    return (
      <PageHeader
        title="Vendors"
        description="You do not have permission to view vendors."
      />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Vendors')]}
        icon={<Store className="size-5" />}
        title="Vendors"
        description="Rates and stock the estimator can pick on a material line for the vendor's branches. Delivery is one flat charge per vendor."
        onRefresh={() => vendors.reload()}
        refreshing={vendors.loading}
        actions={
          canManage ? (
            <Button onClick={() => navigate('/app/vendors/new')}>
              <Plus className="size-4" />
              Add vendor
            </Button>
          ) : null
        }
      />
      <PageKpis loading={vendors.initialLoading} items={kpis} />
      <div className="cultivate-filters">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search vendors"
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
      </div>
      {vendors.error ? <Alert variant="error">{vendors.error}</Alert> : null}
      <DataTable
        columns={columns}
        data={vendors.items}
        getRowId={(vendor) => vendor._id}
        loading={vendors.loading}
        pagination={vendors.pagination}
        emptyIcon={<Store className="size-5" />}
        emptyMessage={
          locationFilter
            ? 'No vendors supply this location.'
            : 'No vendors yet. Add a supplier and their material rates.'
        }
        onRowClick={canView || canManage ? (vendor) => navigate(`/app/vendors/${vendor._id}`) : undefined}
      />
    </Stack>
  )
}
