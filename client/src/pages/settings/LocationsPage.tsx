import { Suspense, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, CheckCircle2, Hash, MapPin, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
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
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { organizationService } from '../../services'
import type { GeocodeHit } from '../../services/organization.types'
import { useAuthStore } from '../../store/authStore'
import { addressLatLng } from '../../types/client'
import type { LocationRecord } from '../../types/auth'

type LocationModalMode = 'create' | 'edit'

type LocationFormState = {
  name: string
  code: string
  line1: string
  city: string
  state: string
  isPrimary: boolean
  isActive: boolean
  lat: number | null
  lng: number | null
}

const emptyForm = (): LocationFormState => ({
  name: '',
  code: '',
  line1: '',
  city: '',
  state: '',
  isPrimary: false,
  isActive: true,
  lat: null,
  lng: null,
})

function formFromLocation(location: LocationRecord): LocationFormState {
  const point = addressLatLng(location.address)
  return {
    name: location.name,
    code: location.code ?? '',
    line1: location.address?.line1 ?? '',
    city: location.address?.city ?? '',
    state: location.address?.state ?? '',
    isPrimary: Boolean(location.isPrimary),
    isActive: location.isActive !== false,
    lat: point?.lat ?? null,
    lng: point?.lng ?? null,
  }
}

export function LocationsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const bootstrap = useAuthStore((state) => state.bootstrap)
  const canManage = hasPermission('locations.manage')

  const [locations, setLocations] = useState<LocationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<LocationModalMode>('create')
  const [editingLocation, setEditingLocation] = useState<LocationRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<LocationRecord | null>(null)
  const [form, setForm] = useState<LocationFormState>(emptyForm)
  const { dirty: locationDirty, syncBaseline: syncLocationBaseline } = useFormDirty(form)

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
    const next = emptyForm()
    setModalMode('create')
    setEditingLocation(null)
    setForm(next)
    syncLocationBaseline(next)
    setModalError('')
    setModalOpen(true)
  }

  function openEditModal(location: LocationRecord) {
    const next = formFromLocation(location)
    setModalMode('edit')
    setEditingLocation(location)
    setForm(next)
    syncLocationBaseline(next)
    setModalError('')
    setModalOpen(true)
  }

  function closeModal() {
    if (saving) return
    setModalOpen(false)
    setEditingLocation(null)
    setModalError('')
  }

  async function refreshAfterChange() {
    await load()
    await bootstrap()
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canManage || !locationDirty) return

    setSaving(true)
    setModalError('')

    const code = form.code.trim()
    if (!code) {
      setModalError('Code is required.')
      setSaving(false)
      return
    }

    const payload = {
      name: form.name.trim(),
      code,
      isPrimary: form.isPrimary,
      address: {
        line1: form.line1 || undefined,
        city: form.city || undefined,
        state: form.state || undefined,
        lat: form.lat,
        lng: form.lng,
      },
    }

    try {
      if (modalMode === 'create') {
        await organizationService.createLocation(payload)
      } else if (editingLocation) {
        await organizationService.updateLocation(editingLocation._id, {
          ...payload,
          isActive: form.isActive,
        })
      }
      setModalOpen(false)
      setEditingLocation(null)
      await refreshAfterChange()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function deleteLocation(location: LocationRecord) {
    if (!canManage) return

    setDeleting(true)
    setError('')
    try {
      await organizationService.deleteLocation(location._id)
      setDeleteTarget(null)
      await refreshAfterChange()
    } catch (err) {
      setDeleteTarget(null)
      setError(getErrorMessage(err))
    } finally {
      setDeleting(false)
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
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            className: 'w-40',
            cell: (location: LocationRecord) => (
              <div
                className="flex items-center gap-2"
                onClick={(event) => event.stopPropagation()}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditModal(location)}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${location.name}`}
                  onClick={() => {
                    setError('')
                    setDeleteTarget(location)
                  }}
                >
                  <Trash2 className="size-3.5 text-danger" />
                </Button>
              </div>
            ),
          } satisfies DataTableColumn<LocationRecord>,
        ]
      : []),
  ]

  const isEdit = modalMode === 'edit'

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
        onRowClick={canManage ? (location) => openEditModal(location) : undefined}
      />

      <Drawer
        open={modalOpen}
        onClose={closeModal}
        icon={<MapPin className="size-5" />}
        title={isEdit ? 'Edit location' : 'Add location'}
        description={
          isEdit
            ? 'Update this branch or market for the company.'
            : 'Create another branch or market for this company.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={closeModal}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="location-form"
              disabled={saving || !locationDirty}
              icon={<Check className="size-4" />}
            >
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add location'}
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
            <Field label="Code" htmlFor="code" requiredMark>
              <Input
                leadingIcon={<Hash className="size-4" />}
                id="code"
                required
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
                placeholder="PR"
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
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Toggle
              label="Primary location"
              checked={form.isPrimary}
              onChange={(isPrimary) => setForm({ ...form, isPrimary })}
            />
            {isEdit ? (
              <Toggle
                label="Active"
                checked={form.isActive}
                onChange={(isActive) => setForm({ ...form, isActive })}
              />
            ) : null}
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && void deleteLocation(deleteTarget)}
        icon={<Trash2 className="size-5" />}
        title="Delete location?"
        description={deleteTarget ? `"${deleteTarget.name}" will be removed.` : undefined}
        confirmLabel="Delete location"
        busyLabel="Deleting…"
        busy={deleting}
      >
        <p className="text-sm text-muted">
          Locations still assigned to clients, users, quotes, projects, or contracts cannot be
          deleted. The only remaining office location also cannot be deleted.
        </p>
      </ConfirmDialog>
    </Stack>
  )
}
