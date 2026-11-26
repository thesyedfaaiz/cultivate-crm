import { Suspense, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, CheckCircle2, Hash, MapPin, Plus, Star } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  Drawer,
  MapPicker,
  PageHeader,
  PageKpis,
  Row,
  Stack,
  Toggle,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { organizationService } from '../../services'
import type { GeocodeHit } from '../../services/organization.types'
import { useAuthStore } from '../../store/authStore'
import type { LocationRecord } from '../../types/auth'

export function LocationsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('locations.manage')
  const [locations, setLocations] = useState<LocationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    name: '',
    code: '',
    line1: '',
    city: '',
    state: '',
    isPrimary: false,
    lat: null as number | null,
    lng: null as number | null,
  })

  async function load() {
    setLoading(true)
    try {
      setLocations(await organizationService.listLocations())
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const kpis = useMemo(() => {
    const active = locations.filter((item) => item.isActive !== false).length
    const primary = locations.filter((item) => item.isPrimary).length
    return [
      {
        id: 'total',
        label: 'Total locations',
        value: locations.length,
        icon: <MapPin className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: active,
        icon: <CheckCircle2 className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'primary',
        label: 'Primary',
        value: primary,
        icon: <Star className="size-5" />,
        tone: 'orange' as const,
      },
    ]
  }, [locations])

  function openCreateModal() {
    setForm({
      name: '',
      code: '',
      line1: '',
      city: '',
      state: '',
      isPrimary: false,
      lat: null,
      lng: null,
    })
    setModalError('')
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    try {
      await organizationService.createLocation({
        name: form.name,
        code: form.code || undefined,
        isPrimary: form.isPrimary,
        address: {
          line1: form.line1 || undefined,
          city: form.city || undefined,
          state: form.state || undefined,
          lat: form.lat,
          lng: form.lng,
        },
      })
      setModalOpen(false)
      await load()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<LocationRecord>> = [
    {
      id: 'name',
      header: 'Name',
      cell: (location) => (
        <span className="inline-flex items-center gap-2">
          <strong>{location.name}</strong>
          {location.isPrimary ? <Badge>Primary</Badge> : null}
        </span>
      ),
    },
    {
      id: 'code',
      header: 'Code',
      cell: (location) => location.code || '—',
    },
    {
      id: 'city',
      header: 'City',
      cell: (location) =>
        [location.address?.city, location.address?.state].filter(Boolean).join(', ') || '—',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (location) => (location.isActive === false ? 'Inactive' : 'Active'),
      className: 'w-28',
    },
    createdAtColumn<LocationRecord>(),
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Office locations')]}
        icon={<MapPin className="size-5" />}
        title="Office locations"
        description="Branches and markets every record is assigned to."
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canManage ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Add office location
            </Button>
          ) : null
        }
      />

      <PageKpis loading={loading && locations.length === 0} items={kpis} />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={locations}
        getRowId={(location) => location._id}
        loading={loading}
        emptyIcon={<MapPin className="size-5" />}
        emptyMessage="No locations yet."
      />

      <Drawer
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        icon={<MapPin className="size-5" />}
        title="Add location"
        description="Create another branch or market for this company."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="location-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : 'Add location'}
            </Button>
          </>
        }
      >
        <form id="location-form" className="space-y-4" onSubmit={onSubmit}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Row>
            <Field label="Name" htmlFor="name">
              <Input
                leadingIcon={<MapPin className="size-4" />}
                id="name"
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Code" htmlFor="code">
              <Input
                leadingIcon={<Hash className="size-4" />}
                id="code"
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
              />
            </Field>
          </Row>
          <Field label="Street address" htmlFor="line1">
            <Input
              leadingIcon={<MapPin className="size-4" />}
              id="line1"
              value={form.line1}
              onChange={(event) => setForm({ ...form, line1: event.target.value })}
            />
          </Field>
          <Row>
            <Field label="City" htmlFor="city">
              <Input
                leadingIcon={<MapPin className="size-4" />}
                id="city"
                value={form.city}
                onChange={(event) => setForm({ ...form, city: event.target.value })}
              />
            </Field>
            <Field label="State" htmlFor="state">
              <Input
                leadingIcon={<MapPin className="size-4" />}
                id="state"
                value={form.state}
                onChange={(event) => setForm({ ...form, state: event.target.value })}
              />
            </Field>
          </Row>
          <Field
            label="Map location"
            htmlFor="location-map"
            hint="Search for a place, or drop a pin. Choosing a result fills the address, city, and state."
          >
            <Suspense
              fallback={
                <div className="h-64 animate-pulse rounded-[18px] border border-line/70 bg-cream-200/50 dark:border-white/10 dark:bg-white/5" />
              }
            >
              <MapPicker
                value={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null}
                address={{ street: form.line1, city: form.city, state: form.state }}
                onSelect={(hit: GeocodeHit) => {
                  const address = hit.address
                  setForm((current) => ({
                    ...current,
                    line1: address?.line1 || current.line1,
                    city: address?.city || current.city,
                    state: address?.state || current.state,
                    lat: hit.lat,
                    lng: hit.lng,
                  }))
                }}
                onChange={(point) =>
                  setForm((current) => ({
                    ...current,
                    lat: point?.lat ?? null,
                    lng: point?.lng ?? null,
                  }))
                }
              />
            </Suspense>
          </Field>
          <Toggle
            label="Primary location"
            checked={form.isPrimary}
            onChange={(isPrimary) => setForm({ ...form, isPrimary })}
          />
        </form>
      </Drawer>
    </Stack>
  )
}
