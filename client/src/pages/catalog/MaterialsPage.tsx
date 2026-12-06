import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Boxes, Check, DollarSign, Package, Plus, Ruler, ToggleLeft } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  Drawer,
  PageHeader,
  PageKpis,
  SearchInput,
  Select,
  Stack,
  TableName,
  Toggle,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { MATERIAL_CATEGORIES } from '../../lib/catalogLabels'
import { catalogService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import { MATERIAL_UNIT_OPTIONS, type MaterialRecord, type MaterialUnit } from '../../types/catalog'
import { money } from '../../types/quote'

interface MaterialForm {
  name: string
  category: string
  defaultUnit: MaterialUnit
  manualCost: string
  isActive: boolean
}

const emptyForm = (): MaterialForm => ({
  name: '',
  category: '',
  defaultUnit: 'EA',
  manualCost: '',
  isActive: true,
})

export function MaterialsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('catalog.manage')
  const canView = hasPermission('catalog.view')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [saving, setSaving] = useState(false)
  const materials = usePagedList<MaterialRecord>({
    enabled: canView,
    filters: `${query}|${category}`,
    load: (paging) =>
      catalogService.listMaterials({
        activeOnly: false,
        q: query,
        category: category || undefined,
        ...paging,
      }),
  })
  const [modalError, setModalError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<MaterialRecord | null>(null)
  const [form, setForm] = useState<MaterialForm>(emptyForm())

  const kpis = useMemo(
    () => [
      {
        id: 'total',
        label: 'Materials',
        value: materials.total,
        icon: <Boxes className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: materials.counts.active ?? 0,
        icon: <ToggleLeft className="size-5" />,
        tone: 'gold' as const,
      },
    ],
    [materials.counts.active, materials.total],
  )

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setModalError('')
    setModalOpen(true)
  }

  function openEdit(material: MaterialRecord) {
    setEditing(material)
    setForm({
      name: material.name,
      category: material.category ?? '',
      defaultUnit: material.defaultUnit,
      manualCost: String(material.manualCost ?? ''),
      isActive: material.isActive,
    })
    setModalError('')
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    if (!form.category) {
      setModalError('Choose a category.')
      setSaving(false)
      return
    }
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        defaultUnit: form.defaultUnit,
        manualCost: Number(form.manualCost || 0),
        isActive: form.isActive,
      }
      if (editing) await catalogService.updateMaterial(editing._id, payload)
      else await catalogService.createMaterial(payload)
      setModalOpen(false)
      materials.reset()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<MaterialRecord>> = [
    {
      id: 'name',
      header: 'Material',
      className: 'w-[45%]',
      cell: (material) => <TableName name={material.name} />,
    },
    {
      id: 'category',
      header: 'Category',
      className: 'w-[22%]',
      cell: (material) => material.category || '—',
    },
    {
      id: 'unit',
      header: 'Unit',
      className: 'w-16',
      cell: (material) => material.defaultUnit,
    },
    {
      id: 'cost',
      header: 'Manual cost',
      className: 'w-28 whitespace-nowrap',
      cell: (material) => money(material.manualCost),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (material) => (
        <Badge
          variant={material.isActive ? 'forest' : 'cream'}
          icon={<ToggleLeft className="size-3" />}
        >
          {material.isActive ? 'Active' : 'Archived'}
        </Badge>
      ),
    },
    {
      ...createdAtColumn<MaterialRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Materials')]}
        icon={<Package className="size-5" />}
        title="Materials"
        description="Shared catalog for service recipes and vendor rates."
        onRefresh={() => materials.reload()}
        refreshing={materials.loading}
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              Add material
            </Button>
          ) : null
        }
      />
      <PageKpis loading={materials.initialLoading} items={kpis} />
      <div className="cultivate-filters">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search materials"
          className="min-w-0 sm:col-span-2 lg:min-w-[220px] lg:flex-1"
        />
        <Select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="min-w-[12rem]"
        >
          <option value="">All categories</option>
          {MATERIAL_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
      </div>
      {materials.error ? <Alert variant="error">{materials.error}</Alert> : null}
      <DataTable
        columns={columns}
        data={materials.items}
        getRowId={(material) => material._id}
        loading={materials.loading}
        pagination={materials.pagination}
        emptyIcon={<Package className="size-5" />}
        emptyMessage="No materials yet. Add pavers, soil, or plants so recipes can pick them."
        onRowClick={canManage ? openEdit : undefined}
      />
      <Drawer
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        icon={<Package className="size-5" />}
        title={editing ? 'Edit material' : 'Add material'}
        description="Manual cost is used on a quote when the estimator does not pick a vendor."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="material-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : editing ? 'Save material' : 'Create material'}
            </Button>
          </>
        }
      >
        <form id="material-form" className="space-y-4" onSubmit={onSubmit}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field label="Name" htmlFor="material-name" requiredMark>
            <Input
              leadingIcon={<Package className="size-4" />}
              id="material-name"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <Field label="Category" htmlFor="material-category" requiredMark>
            <Select
              id="material-category"
              required
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            >
              <option value="">Select category</option>
              {MATERIAL_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Default unit" htmlFor="material-unit">
            <Select
              leadingIcon={<Ruler className="size-4" />}
              id="material-unit"
              value={form.defaultUnit}
              onChange={(event) => setForm({ ...form, defaultUnit: event.target.value as MaterialUnit })}
            >
              {MATERIAL_UNIT_OPTIONS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Manual cost" htmlFor="material-cost" hint="Per default unit.">
            <Input
              leadingIcon={<DollarSign className="size-4" />}
              id="material-cost"
              type="number"
              min="0"
              step="0.01"
              value={form.manualCost}
              onChange={(event) => setForm({ ...form, manualCost: event.target.value })}
            />
          </Field>
          </div>
          <Toggle
            checked={form.isActive}
            onChange={(isActive) => setForm({ ...form, isActive })}
            label="Active"
          />
        </form>
      </Drawer>
    </Stack>
  )
}
