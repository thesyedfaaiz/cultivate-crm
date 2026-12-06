import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FlaskConical, Layers3, Plus, Shovel, Tag, ToggleLeft } from 'lucide-react'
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
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { SERVICE_CATEGORIES } from '../../lib/catalogLabels'
import { formatWorkLabel, isLumpSumWork } from '../../lib/workCatalog'
import { catalogService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { PRICING_MODE_OPTIONS, type ServiceRecord } from '../../types/catalog'

export function ServicesPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('catalog.manage')
  const canView = hasPermission('catalog.view')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const services = usePagedList<ServiceRecord>({
    enabled: canView,
    filters: `${query}|${category}`,
    load: (paging) =>
      catalogService.listServices({
        activeOnly: false,
        q: query,
        category: category || undefined,
        ...paging,
      }),
  })

  const kpis = useMemo(() => {
    const active = services.counts.active ?? 0
    const simple = services.counts.simple ?? 0
    const lump = services.counts.lump ?? 0
    const recipe = services.counts.recipe ?? 0
    return [
      {
        id: 'total',
        label: 'Total services',
        value: services.total,
        icon: <Shovel className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: active,
        icon: <ToggleLeft className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'simple',
        label: 'Simple rate',
        value: simple,
        icon: <Layers3 className="size-5" />,
        tone: 'blue' as const,
      },
      {
        id: 'lump',
        label: 'Lump sum',
        value: lump,
        icon: <Tag className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'recipe',
        label: 'Material recipe',
        value: recipe,
        icon: <FlaskConical className="size-5" />,
        tone: 'orange' as const,
      },
    ]
  }, [services.counts, services.total])

  const columns: Array<DataTableColumn<ServiceRecord>> = [
    {
      id: 'name',
      header: 'Service',
      className: 'w-[32%]',
      cell: (service) => (
        <TableName
          name={service.name}
          description={service.description}
          addon={service.isDesign ? <Badge variant="gold">Design</Badge> : null}
        />
      ),
    },
    {
      id: 'category',
      header: 'Category',
      className: 'w-[14%]',
      cell: (service) => service.category || '—',
    },
    {
      id: 'projectTypes',
      header: 'Types',
      className: 'w-[18%]',
      cell: (service) => (
        <TrimmedDescription
          className="mt-0"
          text={formatWorkLabel(service.workType, service.projectTypes)}
        />
      ),
    },
    {
      id: 'mode',
      header: 'Pricing',
      className: 'w-[9rem]',
      cell: (service) => (
        <Badge
          variant={service.pricingMode === 'material' ? 'orange' : 'forest'}
          icon={
            service.pricingMode === 'material' ? (
              <Layers3 className="size-3" />
            ) : (
              <Tag className="size-3" />
            )
          }
        >
          {isLumpSumWork(service.workType)
            ? 'Lump sum'
            : PRICING_MODE_OPTIONS.find((item) => item.value === service.pricingMode)?.label}
        </Badge>
      ),
    },
    {
      id: 'stages',
      header: 'Stages',
      className: 'w-[4.5rem]',
      cell: (service) => (service.stages?.length ? String(service.stages.length) : '—'),
    },
    {
      id: 'unit',
      header: 'Unit',
      cell: (service) => service.unit,
      className: 'w-14',
    },
    {
      id: 'sell',
      header: 'Sell',
      cell: (service) =>
        isLumpSumWork(service.workType) || service.pricingMode === 'simple'
          ? `$${Number(service.sellPrice).toFixed(2)}`
          : 'Recipe',
      className: 'w-24 whitespace-nowrap',
    },
    {
      ...createdAtColumn<ServiceRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  if (!canView) {
    return (
      <PageHeader
        title="Services"
        description="You do not have permission to view the service catalog."
      />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.services]}
        icon={<Shovel className="size-5" />}
        title="Services"
        description="Price sheet behind every quote line."
        onRefresh={() => services.reload()}
        refreshing={services.loading}
        actions={
          canManage ? (
            <Button type="button" onClick={() => navigate('/app/services/new')}>
              <Plus className="size-4" />
              Add service
            </Button>
          ) : null
        }
      />
      <PageKpis className="xl:grid-cols-5" loading={services.initialLoading} items={kpis} />
      {services.error ? <Alert variant="error">{services.error}</Alert> : null}
      <div className="cultivate-filters">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search services"
          className="min-w-0 sm:col-span-2 lg:min-w-[220px] lg:flex-1"
        />
        <Select value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-[12rem]">
          <option value="">All categories</option>
          {SERVICE_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </div>
      <DataTable
        columns={columns}
        data={services.items}
        getRowId={(service) => service._id}
        loading={services.loading}
        pagination={services.pagination}
        emptyIcon={<Shovel className="size-5" />}
        emptyMessage="No services yet. Add turf, pavers, or stage templates to start quoting."
        onRowClick={canManage ? (service) => navigate(`/app/services/${service._id}`) : undefined}
      />
    </Stack>
  )
}
