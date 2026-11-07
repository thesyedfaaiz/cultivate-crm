import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  Row,
  Select,
  Stack,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  PRICING_MODE_OPTIONS,
  SERVICE_CATEGORY_OPTIONS,
  SERVICE_UNIT_OPTIONS,
  type PricingMode,
  type ServiceCategory,
  type ServiceRecord,
  type ServiceUnit,
} from '../../types/catalog'

interface ServiceForm {
  name: string
  category: ServiceCategory
  unit: ServiceUnit
  pricingMode: PricingMode
  description: string
  costPrice: string
  sellPrice: string
  recipeText: string
}

const emptyForm = (): ServiceForm => ({
  name: '',
  category: 'landscape',
  unit: 'SF',
  pricingMode: 'simple',
  description: '',
  costPrice: '',
  sellPrice: '',
  recipeText: '',
})

function parseRecipe(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [materialName, qty, unit, wastage, cost] = line.split('|').map((part) => part.trim())
      return {
        materialName: materialName || 'Material',
        qtyPerUnit: Number(qty || 0),
        materialUnit: unit || 'EA',
        wastagePercent: Number(wastage || 0),
        manualCost: Number(cost || 0),
      }
    })
}

export function ServicesPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('catalog.manage')
  const canView = hasPermission('catalog.view')
  const [services, setServices] = useState<ServiceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ServiceRecord | null>(null)
  const [form, setForm] = useState<ServiceForm>(emptyForm())

  async function load() {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ServiceRecord[] }>(
        '/catalog/services?activeOnly=false',
      )
      setServices(data.data)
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

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setModalError('')
    setModalOpen(true)
  }

  function openEdit(service: ServiceRecord) {
    setEditing(service)
    setForm({
      name: service.name,
      category: service.category,
      unit: service.unit,
      pricingMode: service.pricingMode,
      description: service.description ?? '',
      costPrice: String(service.costPrice ?? ''),
      sellPrice: String(service.sellPrice ?? ''),
      recipeText: (service.recipe ?? [])
        .map(
          (item) =>
            `${item.materialName}|${item.qtyPerUnit}|${item.materialUnit || 'EA'}|${item.wastagePercent || 0}|${item.manualCost || 0}`,
        )
        .join('\n'),
    })
    setModalError('')
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    try {
      const payload = {
        name: form.name,
        category: form.category,
        unit: form.unit,
        pricingMode: form.pricingMode,
        description: form.description || undefined,
        costPrice: Number(form.costPrice || 0),
        sellPrice: Number(form.sellPrice || 0),
        recipe: form.pricingMode === 'material' ? parseRecipe(form.recipeText) : [],
      }
      if (editing) {
        await api.patch(`/catalog/services/${editing._id}`, payload)
      } else {
        await api.post('/catalog/services', payload)
      }
      setModalOpen(false)
      await load()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<ServiceRecord>> = [
    {
      id: 'name',
      header: 'Service',
      cell: (service) => (
        <div>
          <strong>{service.name}</strong>
          <div className="text-sm text-muted">{service.description || '—'}</div>
        </div>
      ),
    },
    {
      id: 'category',
      header: 'Category',
      cell: (service) =>
        SERVICE_CATEGORY_OPTIONS.find((item) => item.value === service.category)?.label ??
        service.category,
    },
    {
      id: 'mode',
      header: 'Pricing',
      cell: (service) => (
        <Badge variant={service.pricingMode === 'material' ? 'orange' : 'forest'}>
          {PRICING_MODE_OPTIONS.find((item) => item.value === service.pricingMode)?.label}
        </Badge>
      ),
    },
    {
      id: 'unit',
      header: 'Unit',
      cell: (service) => service.unit,
      className: 'w-20',
    },
    {
      id: 'sell',
      header: 'Sell',
      cell: (service) =>
        service.pricingMode === 'simple' ? `$${Number(service.sellPrice).toFixed(2)}` : 'Recipe',
      className: 'w-28',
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
        title="Services"
        description="Price sheet for the Quote Builder — simple rates, material recipes, or stage jobs."
        actions={
          canManage ? (
            <Button type="button" onClick={openCreate}>
              <Plus className="size-4" />
              Add service
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={services}
        getRowId={(service) => service._id}
        loading={loading}
        emptyMessage="No services yet. Add turf, pavers, or stage templates to start quoting."
        onRowClick={canManage ? openEdit : undefined}
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editing ? 'Edit service' : 'Add service'}
        description="Simple-rate services use cost & sell. Material-based services use a recipe."
        size="lg"
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="service-form" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save service' : 'Create service'}
            </Button>
          </>
        }
      >
        <form id="service-form" className="space-y-4" onSubmit={onSubmit}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field label="Service name" htmlFor="service-name" requiredMark>
            <Input
              id="service-name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <Row>
            <Field label="Category" htmlFor="service-category">
              <Select
                id="service-category"
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value as ServiceCategory })
                }
              >
                {SERVICE_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Unit" htmlFor="service-unit">
              <Select
                id="service-unit"
                value={form.unit}
                onChange={(event) => setForm({ ...form, unit: event.target.value as ServiceUnit })}
              >
                {SERVICE_UNIT_OPTIONS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pricing mode" htmlFor="service-mode">
              <Select
                id="service-mode"
                value={form.pricingMode}
                onChange={(event) =>
                  setForm({ ...form, pricingMode: event.target.value as PricingMode })
                }
              >
                {PRICING_MODE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </Row>
          {form.pricingMode === 'simple' ? (
            <Row>
              <Field label="Cost price" htmlFor="service-cost">
                <Input
                  id="service-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.costPrice}
                  onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
                />
              </Field>
              <Field label="Sell price" htmlFor="service-sell" requiredMark>
                <Input
                  id="service-sell"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.sellPrice}
                  onChange={(event) => setForm({ ...form, sellPrice: event.target.value })}
                />
              </Field>
            </Row>
          ) : null}
          {form.pricingMode === 'material' ? (
            <Field
              label="Recipe"
              htmlFor="service-recipe"
              hint="One material per line: Name | qty per unit | unit | wastage % | manual cost"
            >
              <Textarea
                id="service-recipe"
                value={form.recipeText}
                onChange={(event) => setForm({ ...form, recipeText: event.target.value })}
                placeholder={'Gravel|0.05|ton|5|40\nSand|0.02|ton|0|25'}
              />
            </Field>
          ) : null}
          <Field label="Description / scope" htmlFor="service-description">
            <Textarea
              id="service-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
        </form>
      </Modal>
    </Stack>
  )
}
