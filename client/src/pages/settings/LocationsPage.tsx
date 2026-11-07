import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  Row,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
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
    city: '',
    state: '',
    isPrimary: false,
  })

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: LocationRecord[] }>(
        '/organization/locations',
      )
      setLocations(data.data)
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

  function openCreateModal() {
    setForm({ name: '', code: '', city: '', state: '', isPrimary: false })
    setModalError('')
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    try {
      await api.post('/organization/locations', {
        name: form.name,
        code: form.code || undefined,
        isPrimary: form.isPrimary,
        address: {
          city: form.city || undefined,
          state: form.state || undefined,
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
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Locations')]}
        title="Locations"
        description="Branches and markets under this tenant. Every business record will carry locationId."
        actions={
          canManage ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Add location
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={locations}
        getRowId={(location) => location._id}
        loading={loading}
        emptyMessage="No locations yet."
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Add location"
        description="Create another branch or market for this company."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="location-form" disabled={saving}>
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
                id="name"
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Code" htmlFor="code">
              <Input
                id="code"
                value={form.code}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
              />
            </Field>
          </Row>
          <Row>
            <Field label="City" htmlFor="city">
              <Input
                id="city"
                value={form.city}
                onChange={(event) => setForm({ ...form, city: event.target.value })}
              />
            </Field>
            <Field label="State" htmlFor="state">
              <Input
                id="state"
                value={form.state}
                onChange={(event) => setForm({ ...form, state: event.target.value })}
              />
            </Field>
          </Row>
          <Checkbox
            id="isPrimary"
            label="Primary location"
            checked={form.isPrimary}
            onChange={(event) => setForm({ ...form, isPrimary: event.target.checked })}
          />
        </form>
      </Modal>
    </Stack>
  )
}
