import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Check,
  DollarSign,
  FileText,
  Hash,
  Layers3,
  LayoutGrid,
  Package,
  Pencil,
  Percent,
  Plus,
  Ruler,
  Sparkles,
  Tag,
  Trash2,
  Wrench,
} from 'lucide-react'
import {
  Alert,
  Button,
  DataTable,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  RecordSkeleton,
  SegmentedControl,
  MultiSelect,
  SearchableSelect,
  Select,
  Stack,
  Textarea,
  Toggle,
  Tooltip,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { newId } from '../../lib/id'
import { stageTemplateError } from '../../lib/serviceProgress'
import { serviceWorkTypes, isLumpSumWork, servicePriceError, type ProjectSubtypeId, type WorkTypeId } from '../../lib/workCatalog'
import { MATERIAL_CATEGORIES, SERVICE_CATEGORIES, materialPickerOption } from '../../lib/catalogLabels'
import { catalogService, organizationService } from '../../services'
import { collectPages } from '../../services/pagination'
import { useAuthStore } from '../../store/authStore'
import {
  MATERIAL_UNIT_OPTIONS,
  PRICING_MODE_OPTIONS,
  SERVICE_UNIT_OPTIONS,
  type MaterialRecord,
  type MaterialUnit,
  type PricingMode,
  type ServiceUnit,
} from '../../types/catalog'
import { money } from '../../types/quote'

interface RecipeRow {
  key: string
  materialId: string
  materialName: string
  qtyPerUnit: string
  materialUnit: string
  wastagePercent: string
  manualCost: string
}

interface StageRow {
  key: string
  name: string
  weight: string
}

interface ServiceForm {
  name: string
  category: string
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
  unit: ServiceUnit
  pricingMode: PricingMode
  description: string
  costPrice: string
  sellPrice: string
  isDesign: boolean
  isActive: boolean
  recipe: RecipeRow[]
  stages: StageRow[]
}

function emptyForm(): ServiceForm {
  return {
    name: '',
    category: '',
    workType: 'outdoor',
    projectTypes: ['landscaping'],
    unit: 'SF',
    pricingMode: 'simple',
    description: '',
    costPrice: '',
    sellPrice: '',
    isDesign: false,
    isActive: true,
    recipe: [],
    stages: [],
  }
}

function blankRecipe(wastage: number): RecipeRow {
  return {
    key: newId(),
    materialId: '',
    materialName: '',
    qtyPerUnit: '1',
    materialUnit: 'EA',
    wastagePercent: String(wastage),
    manualCost: '0',
  }
}

function blankStage(existing: StageRow[]): StageRow {
  const used = existing.reduce((sum, stage) => sum + (Number(stage.weight) || 0), 0)
  const remaining = 100 - used
  return {
    key: newId(),
    name: '',
    weight: remaining >= 1 && remaining <= 100 ? String(remaining) : '',
  }
}

function lineCost(row: RecipeRow) {
  const qty = Number(row.qtyPerUnit || 0)
  const wastage = Number(row.wastagePercent || 0)
  const cost = Number(row.manualCost || 0)
  return qty * (1 + wastage / 100) * cost
}

export function ServiceFormPage() {
  const { serviceId } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('catalog.manage')
  const [materials, setMaterials] = useState<MaterialRecord[]>([])
  const [defaultWastage, setDefaultWastage] = useState(0)
  const [form, setForm] = useState<ServiceForm>(emptyForm())
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const { dirty: serviceDirty, syncBaseline: syncServiceBaseline } = useFormDirty(form)
  const [lineOpen, setLineOpen] = useState(false)
  const [line, setLine] = useState<RecipeRow>(blankRecipe(0))
  const [lineError, setLineError] = useState('')
  const [creatingMaterial, setCreatingMaterial] = useState(false)
  const [materialBusy, setMaterialBusy] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [suggestNotice, setSuggestNotice] = useState('')
  const [materialDraft, setMaterialDraft] = useState({
    name: '',
    category: '',
    unit: 'EA' as MaterialUnit,
    cost: '',
  })
  const [stageOpen, setStageOpen] = useState(false)
  const [stageDraft, setStageDraft] = useState<StageRow>({ key: '', name: '', weight: '' })
  const [stageError, setStageError] = useState('')
  const editingLine = form.recipe.some((row) => row.key === line.key)
  const editingStage = form.stages.some((row) => row.key === stageDraft.key)

  useEffect(() => {
    if (!canManage) return
    let cancelled = false
    setReady(false)
    setLoadError('')
    void Promise.all([
      collectPages((paging) => catalogService.listMaterials({ activeOnly: false, ...paging })),
      organizationService.get().catch(() => null),
      serviceId ? catalogService.getService(serviceId) : Promise.resolve(null),
    ])
      .then(([catalog, org, service]) => {
        if (cancelled) return
        setMaterials(catalog)
        setDefaultWastage(org?.settings?.defaultWastagePercent ?? 0)
        if (service) {
          const lump = isLumpSumWork(service.workType)
          setForm({
            name: service.name,
            category: service.category ?? '',
            workType: service.workType,
            projectTypes: lump ? [] : (service.projectTypes ?? []),
            unit: lump ? 'LS' : service.unit,
            pricingMode: lump ? 'simple' : service.pricingMode,
            description: service.description ?? '',
            costPrice: service.costPrice ? String(service.costPrice) : '',
            sellPrice: service.sellPrice ? String(service.sellPrice) : '',
            isDesign: service.isDesign === true,
            isActive: service.isActive,
            stages: (service.stages ?? []).map((stage, index) => ({
              key: `stage-${index}-${stage.name}`,
              name: stage.name,
              weight: String(stage.weight),
            })),
            recipe: lump
              ? []
              : service.recipe.map((item) => ({
                  key: item._id ?? newId(),
                  materialId: item.materialId ?? '',
                  materialName: item.materialName,
                  qtyPerUnit: String(item.qtyPerUnit),
                  materialUnit: item.materialUnit || service.unit,
                  wastagePercent: String(item.wastagePercent ?? 0),
                  manualCost: String(item.manualCost ?? 0),
                })),
          })
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [canManage, serviceId])

  useEffect(() => {
    if (!ready) return
    syncServiceBaseline(form)
    // Baseline only when the page finishes loading a service (or blank create form).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, serviceId, syncServiceBaseline])

  function materialLabel(row: RecipeRow) {
    return materials.find((item) => item._id === row.materialId)?.name || row.materialName || 'Material'
  }

  function openLine(row?: RecipeRow) {
    setLine(row ?? blankRecipe(defaultWastage))
    setLineError('')
    setCreatingMaterial(false)
    setMaterialDraft({ name: '', category: '', unit: 'EA', cost: '' })
    setLineOpen(true)
  }

  function applyMaterial(materialId: string) {
    const material = materials.find((item) => item._id === materialId)
    setLine((current) => ({
      ...current,
      materialId,
      materialName: material?.name ?? current.materialName,
      materialUnit: material?.defaultUnit ?? current.materialUnit,
      manualCost: material ? String(material.manualCost) : current.manualCost,
    }))
  }

  function saveLine() {
    if (!line.materialId && !line.materialName.trim()) {
      setLineError('Choose a material, or create one.')
      return
    }
    const duplicate = form.recipe.some(
      (row) =>
        row.key !== line.key &&
        ((line.materialId && row.materialId === line.materialId) ||
          (!line.materialId &&
            row.materialName.trim().toLowerCase() === line.materialName.trim().toLowerCase())),
    )
    if (duplicate) {
      setLineError('That material is already in the recipe.')
      return
    }
    setForm((current) => {
      const exists = current.recipe.some((row) => row.key === line.key)
      return {
        ...current,
        recipe: exists
          ? current.recipe.map((row) => (row.key === line.key ? line : row))
          : [...current.recipe, line],
      }
    })
    setLineOpen(false)
  }

  function openStage(row?: StageRow) {
    setStageDraft(row ?? blankStage(form.stages))
    setStageError('')
    setStageOpen(true)
  }

  function saveStage() {
    const name = stageDraft.name.trim()
    if (!name) {
      setStageError('Each stage needs a name.')
      return
    }
    const duplicate = form.stages.some(
      (row) => row.key !== stageDraft.key && row.name.trim().toLowerCase() === name.toLowerCase(),
    )
    if (duplicate) {
      setStageError('Stage names on a service must be unique.')
      return
    }
    const weight = Number(stageDraft.weight)
    if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
      setStageError('Each stage weight is a whole number from 1 to 100.')
      return
    }
    const next = { ...stageDraft, name, weight: String(weight) }
    setForm((current) => {
      const exists = current.stages.some((row) => row.key === next.key)
      return {
        ...current,
        stages: exists
          ? current.stages.map((row) => (row.key === next.key ? next : row))
          : [...current.stages, next],
      }
    })
    setStageOpen(false)
  }

  async function createCatalogMaterial() {
    if (!materialDraft.name.trim()) {
      setLineError('Material name is required.')
      return
    }
    if (!materialDraft.category) {
      setLineError('Choose a material category.')
      return
    }
    setMaterialBusy(true)
    setLineError('')
    try {
      const created = await catalogService.createMaterial({
        name: materialDraft.name.trim(),
        category: materialDraft.category,
        defaultUnit: materialDraft.unit,
        manualCost: Number(materialDraft.cost || 0),
        isActive: true,
      })
      setMaterials((current) =>
        [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
      )
      setLine((current) => ({
        ...current,
        materialId: created._id,
        materialName: created.name,
        materialUnit: created.defaultUnit,
        manualCost: String(created.manualCost ?? 0),
      }))
      setCreatingMaterial(false)
      setMaterialDraft({ name: '', category: '', unit: 'EA', cost: '' })
    } catch (err) {
      setLineError(getErrorMessage(err))
    } finally {
      setMaterialBusy(false)
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!serviceDirty) return
    setFormError('')
    if (!form.category) {
      setFormError('Choose a category.')
      return
    }
    const lump = isLumpSumWork(form.workType)
    const pricingMode = lump ? 'simple' : form.pricingMode
    const unit = lump ? 'LS' : form.unit
    if (pricingMode === 'simple' && Number(form.sellPrice || 0) <= 0) {
      setFormError(lump ? 'Lump-sum services need a sell price.' : 'Simple-rate services need a sell price.')
      return
    }
    const subtypeChoices =
      serviceWorkTypes().find((item) => item.id === form.workType)?.projectTypes ?? []
    if (subtypeChoices.length > 0 && form.projectTypes.length === 0) {
      setFormError('Choose at least one project type.')
      return
    }
    const priceError = servicePriceError(form.workType, pricingMode, unit)
    if (priceError) {
      setFormError(priceError)
      return
    }
    if (
      pricingMode === 'material' &&
      form.recipe.some((row) => !row.materialId && !row.materialName.trim())
    ) {
      setFormError('Each recipe row needs a material.')
      return
    }
    const stages = form.stages.map((stage) => ({
      name: stage.name.trim(),
      weight: Number(stage.weight),
    }))
    const stagesError = stageTemplateError(stages)
    if (stagesError) {
      setFormError(stagesError)
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        workType: form.workType,
        projectTypes: lump ? [] : form.projectTypes,
        unit,
        pricingMode,
        description: form.description.trim() || undefined,
        costPrice: Number(form.costPrice || 0),
        sellPrice: Number(form.sellPrice || 0),
        isDesign: form.isDesign,
        isActive: form.isActive,
        stages,
        recipe:
          pricingMode === 'material'
            ? form.recipe.map((row) => ({
                materialId: row.materialId || undefined,
                materialName:
                  materials.find((item) => item._id === row.materialId)?.name ||
                  row.materialName.trim(),
                qtyPerUnit: Number(row.qtyPerUnit || 0),
                materialUnit: row.materialUnit,
                wastagePercent: Number(row.wastagePercent || 0),
                manualCost: Number(row.manualCost || 0),
              }))
            : [],
      }
      if (serviceId) await catalogService.updateService(serviceId, payload)
      else await catalogService.createService(payload)
      navigate('/app/services')
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function suggestQuantities() {
    if (suggesting || saving) return
    setSuggestError('')
    setSuggestNotice('')
    if (!form.name.trim()) {
      setSuggestError('Enter a service name before suggesting a recipe.')
      return
    }
    if (!form.category) {
      setSuggestError('Choose a category before suggesting a recipe.')
      return
    }
    const materialIds = form.recipe.map((row) => row.materialId).filter(Boolean)
    if (materialIds.length === 0 || materialIds.length !== form.recipe.length) return
    setSuggesting(true)
    try {
      const result = await catalogService.suggestRecipeQuantities({
        serviceId,
        name: form.name.trim(),
        category: form.category,
        workType: form.workType,
        projectTypes: form.projectTypes,
        unit: form.unit,
        description: form.description.trim() || undefined,
        materialIds,
      })
      const byId = new Map(result.quantities.map((row) => [row.materialId, row]))
      setForm((current) => ({
        ...current,
        recipe: current.recipe.map((row) => {
          const suggestion = byId.get(row.materialId)
          if (!suggestion) return row
          return {
            ...row,
            qtyPerUnit: String(suggestion.qtyPerUnit),
            wastagePercent: String(suggestion.wastagePercent),
          }
        }),
      }))
      setSuggestNotice('Review the recipe, then save the service.')
    } catch (err) {
      setSuggestError(getErrorMessage(err))
    } finally {
      setSuggesting(false)
    }
  }

  const columns: Array<DataTableColumn<RecipeRow>> = [
    {
      id: 'material',
      header: 'Material',
      className: 'w-[36%]',
      cell: (row) => <TrimmedDescription className="mt-0 text-ink" text={materialLabel(row)} />,
    },
    {
      id: 'qty',
      header: 'Qty per unit',
      className: 'w-[8rem] whitespace-nowrap',
      cell: (row) => row.qtyPerUnit || '0',
    },
    {
      id: 'unit',
      header: 'Material unit',
      className: 'w-[8rem] whitespace-nowrap',
      cell: (row) => row.materialUnit,
    },
    {
      id: 'wastage',
      header: 'Wastage %',
      className: 'w-[7rem] whitespace-nowrap',
      cell: (row) => `${row.wastagePercent || 0}%`,
    },
    {
      id: 'cost',
      header: 'Cost',
      className: 'w-[7rem] whitespace-nowrap',
      cell: (row) => money(lineCost(row)),
    },
    {
      id: 'actions',
      header: '',
      headerClassName: 'w-24',
      className: 'w-24',
      cell: (row) => (
        <div className="flex justify-end gap-1">
          <IconButton aria-label={`Edit ${materialLabel(row)}`} onClick={() => openLine(row)}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            aria-label={`Remove ${materialLabel(row)}`}
            tone="danger"
            onClick={() =>
              setForm((current) => ({
                ...current,
                recipe: current.recipe.filter((item) => item.key !== row.key),
              }))
            }
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      ),
    },
  ]

  const stageColumns: Array<DataTableColumn<StageRow>> = [
    {
      id: 'name',
      header: 'Stage',
      className: 'w-[70%]',
      cell: (stage) => <TrimmedDescription className="mt-0 text-ink" text={stage.name} />,
    },
    {
      id: 'weight',
      header: 'Weight',
      headerClassName: 'w-24',
      className: 'w-24 whitespace-nowrap',
      cell: (stage) => `${stage.weight}%`,
    },
    {
      id: 'actions',
      header: '',
      headerClassName: 'w-24',
      className: 'w-24',
      cell: (stage) => (
        <div className="flex justify-end gap-1">
          <IconButton aria-label={`Edit ${stage.name || 'stage'}`} onClick={() => openStage(stage)}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            aria-label={`Remove ${stage.name || 'stage'}`}
            tone="danger"
            onClick={() =>
              setForm((current) => ({
                ...current,
                stages: current.stages.filter((item) => item.key !== stage.key),
              }))
            }
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      ),
    },
  ]

  if (!canManage) {
    return (
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.services]}
        title="Services"
        description="You do not have permission to manage services."
      />
    )
  }

  if (!ready) {
    const title = serviceId ? 'Edit service' : 'Add service'
    return (
      <RecordSkeleton
        layout="form"
        breadcrumbs={[crumb.crm, crumb.services, crumb.here(title)]}
        icon={<Layers3 className="size-5" />}
        title={title}
        description="Outdoor work uses a unit rate or a material recipe. Construction and inspection are one lump sum."
      />
    )
  }

  if (loadError) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.services, crumb.here('Service')]}
          title="Service"
          description="This service could not be opened."
        />
        <Alert variant="error">{loadError}</Alert>
        <div>
          <Button type="button" variant="outline" onClick={() => navigate('/app/services')}>
            Back to services
          </Button>
        </div>
      </Stack>
    )
  }

  const title = serviceId ? 'Edit service' : 'Add service'
  const selectedWork = serviceWorkTypes().find((item) => item.id === form.workType)
  const lumpService = selectedWork?.price === 'lump'
  const subtypeOptions = selectedWork?.projectTypes ?? []
  const recipeMaterialsReady =
    form.recipe.length > 0 && form.recipe.every((row) => Boolean(row.materialId))

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.services, crumb.here(title)]}
        icon={<Layers3 className="size-5" />}
        title={title}
        description="Outdoor work uses a unit rate or a material recipe. Construction and inspection are one lump sum."
        actions={
          <>
            <Button type="button" variant="outline" disabled={saving} onClick={() => navigate('/app/services')}>
              Cancel
            </Button>
            <Button type="submit" form="service-form" disabled={saving || suggesting || !serviceDirty}>
              <Check className="size-4" />
              {saving ? 'Saving…' : 'Save service'}
            </Button>
          </>
        }
      />
      <form id="service-form" className="cultivate-reveal space-y-5" onSubmit={onSubmit}>
        {formError ? <Alert variant="error">{formError}</Alert> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Service name" htmlFor="service-name" requiredMark>
              <Input
                leadingIcon={<Wrench className="size-4" />}
                id="service-name"
                required
                value={form.name}
                placeholder="Enter service name"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Category" htmlFor="service-category" requiredMark>
              <Select
                id="service-category"
                required
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              >
                <option value="">Select category</option>
                {SERVICE_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Work type" htmlFor="service-work-type">
              <Select
                leadingIcon={<LayoutGrid className="size-4" />}
                id="service-work-type"
                value={form.workType}
                onChange={(event) => {
                  const next = event.target.value as WorkTypeId
                  const work = serviceWorkTypes().find((item) => item.id === next)
                  const nextLump = work?.price === 'lump'
                  setForm({
                    ...form,
                    workType: next,
                    projectTypes: nextLump ? [] : work?.projectTypes[0] ? [work.projectTypes[0].id] : [],
                    ...(nextLump ? { pricingMode: 'simple' as const, unit: 'LS' as const, recipe: [] } : {}),
                  })
                }}
              >
                {serviceWorkTypes().map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            {subtypeOptions.length > 0 ? (
              <Field label="Project types" htmlFor="service-project-types">
                <MultiSelect
                  id="service-project-types"
                  value={form.projectTypes}
                  minSelected={1}
                  placeholder="Select project types"
                  options={subtypeOptions.map((option) => ({ value: option.id, label: option.label }))}
                  onChange={(next) => setForm({ ...form, projectTypes: next as ProjectSubtypeId[] })}
                />
              </Field>
            ) : null}
            {lumpService ? (
              <p className="self-end pb-2 text-sm text-muted sm:col-span-2">
                {selectedWork?.label} is one lump sum: one cost and one sell price. The unit is LS.
              </p>
            ) : (
              <Field label="Unit" htmlFor="service-unit">
                <Select
                  leadingIcon={<Ruler className="size-4" />}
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
            )}
            {lumpService ? null : (
            <div className="sm:col-span-2 lg:col-span-4">
              <p className="mb-1.5 text-sm font-medium text-ink">Pricing mode</p>
              <SegmentedControl
                items={PRICING_MODE_OPTIONS.map((option) => ({
                  id: option.value,
                  label: option.label,
                  icon:
                    option.value === 'material' ? (
                      <Layers3 className="size-4" />
                    ) : (
                      <Tag className="size-4" />
                    ),
                }))}
                value={form.pricingMode}
                onChange={(id) => setForm({ ...form, pricingMode: id as PricingMode })}
              />
            </div>
            )}
            {lumpService || form.pricingMode === 'simple' ? (
              <>
                <Field
                  label={lumpService ? 'Cost' : 'Cost price'}
                  htmlFor="service-cost"
                >
                  <Input
                    leadingIcon={<DollarSign className="size-4" />}
                    id="service-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    placeholder="0.00"
                    onChange={(event) => setForm({ ...form, costPrice: event.target.value })}
                  />
                </Field>
                <Field
                  label={lumpService ? 'Sell' : 'Sell price'}
                  htmlFor="service-sell"
                  requiredMark
                >
                  <Input
                    leadingIcon={<DollarSign className="size-4" />}
                    id="service-sell"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.sellPrice}
                    placeholder="0.00"
                    onChange={(event) => setForm({ ...form, sellPrice: event.target.value })}
                  />
                </Field>
              </>
            ) : null}
            {!lumpService && form.pricingMode === 'material' ? (
              <div className="space-y-3 sm:col-span-2 lg:col-span-4">
                <DataTable
                  columns={columns}
                  data={form.recipe}
                  getRowId={(row) => row.key}
                  emptyIcon={<Package className="size-5" />}
                  emptyMessage="No materials yet. Add the materials this service uses."
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="ghost" onClick={() => openLine()} disabled={suggesting}>
                    <Plus className="size-4" />
                    Add material
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={suggesting || saving || !recipeMaterialsReady}
                    onClick={() => void suggestQuantities()}
                  >
                    <Sparkles className="size-4" />
                    {suggesting ? 'Suggesting…' : 'Suggest recipe'}
                  </Button>
                </div>
                {form.recipe.length > 0 && !recipeMaterialsReady ? (
                  <p className="text-sm text-muted">
                    Choose a catalog material on every row before suggesting a recipe.
                  </p>
                ) : null}
                {suggestError ? <Alert variant="error">{suggestError}</Alert> : null}
                {suggestNotice ? (
                  <Alert variant="success" onClose={() => setSuggestNotice('')}>
                    {suggestNotice}
                  </Alert>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-3 sm:col-span-2 lg:col-span-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">Stages</span>
                <span className="text-sm text-muted">
                  Weights {form.stages.reduce((sum, stage) => sum + (Number(stage.weight) || 0), 0)} / 100
                </span>
              </div>
              <DataTable
                columns={stageColumns}
                data={form.stages}
                getRowId={(row) => row.key}
                emptyIcon={<Layers3 className="size-5" />}
                emptyMessage="No stages yet. Add the stages this service uses."
              />
              <Button type="button" variant="ghost" onClick={() => openStage()}>
                <Plus className="size-4" />
                Add stage
              </Button>
              <p className="text-sm text-muted">
                Weights are the share of this service only (they must add up to 100). A finished stage adds its weight to the service. On a project, every service counts equally — two services means each is half of project progress. Leave stages empty and the project starts with one stage named after the service.
              </p>
            </div>
            <Field label="Description" htmlFor="service-description" className="sm:col-span-2 lg:col-span-4">
              <Textarea
                leadingIcon={<FileText className="size-4" />}
                id="service-description"
                value={form.description}
                placeholder="What this service includes."
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Toggle
              checked={form.isActive}
              onChange={(isActive) => setForm({ ...form, isActive })}
              label="Active"
            />
            <div className="flex items-center gap-1.5">
              <Toggle
                checked={form.isDesign}
                onChange={(isDesign) => setForm({ ...form, isDesign })}
                label="Design service"
              />
              <Tooltip
                content="A quote that needs new design must include a line for a design service. That service is first on the project, with the stages defined here."
                label="About design services"
              />
            </div>
          </div> 
      </form>

      <Modal
        open={lineOpen}
        onClose={() => !materialBusy && setLineOpen(false)}
        icon={<Package className="size-5" />}
        title={editingLine ? 'Edit material' : 'Add material'}
        description="Choose a catalog material, then set how much this service uses per unit."
        footer={
          <>
            <Button type="button" variant="outline" disabled={materialBusy} onClick={() => setLineOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={materialBusy} onClick={saveLine} icon={<Check className="size-4" />}>
              {editingLine ? 'Save material' : 'Add material'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {lineError ? <Alert variant="error">{lineError}</Alert> : null}

          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">1. Material</p>
            {!creatingMaterial ? (
              <>
                <Field label="Catalog material" htmlFor="recipe-material" requiredMark>
                  <SearchableSelect
                    leadingIcon={<Package className="size-4" />}
                    id="recipe-material"
                    value={line.materialId}
                    onChange={applyMaterial}
                    placeholder={line.materialName || 'Select material'}
                    searchPlaceholder="Search materials"
                    options={materials
                      .filter((item) => item.isActive || item._id === line.materialId)
                      .map((item) => materialPickerOption(item))}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setCreatingMaterial(true)
                    setMaterialDraft({ name: '', category: '', unit: 'EA', cost: '' })
                    setLine((current) => ({
                      ...current,
                      materialId: '',
                      materialName: '',
                      materialUnit: 'EA',
                      manualCost: '0',
                    }))
                  }}
                >
                  <Plus className="size-4" />
                  Create new material instead
                </Button>
              </>
            ) : (
              <div className="space-y-3 rounded-2xl border border-line p-3 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Create catalog material</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCreatingMaterial(false)
                      setMaterialDraft({ name: '', category: '', unit: 'EA', cost: '' })
                    }}
                  >
                    Use existing
                  </Button>
                </div>
                <Field label="Name" htmlFor="new-material-name" requiredMark>
                  <Input
                    leadingIcon={<Package className="size-4" />}
                    id="new-material-name"
                    value={materialDraft.name}
                    placeholder="Base Gravel"
                    onChange={(event) => setMaterialDraft({ ...materialDraft, name: event.target.value })}
                  />
                </Field>
                <Field label="Category" htmlFor="new-material-category" requiredMark>
                  <Select
                    id="new-material-category"
                    value={materialDraft.category}
                    onChange={(event) => setMaterialDraft({ ...materialDraft, category: event.target.value })}
                  >
                    <option value="">Select category</option>
                    {MATERIAL_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Unit" htmlFor="new-material-unit" hint="Catalog unit for this material.">
                    <Select
                      leadingIcon={<Ruler className="size-4" />}
                      id="new-material-unit"
                      value={materialDraft.unit}
                      onChange={(event) => {
                        const unit = event.target.value as MaterialUnit
                        setMaterialDraft((current) => ({ ...current, unit }))
                        setLine((current) => ({ ...current, materialUnit: unit }))
                      }}
                    >
                      {MATERIAL_UNIT_OPTIONS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Manual cost" htmlFor="new-material-cost" hint="Default cost for quotes.">
                    <Input
                      leadingIcon={<DollarSign className="size-4" />}
                      id="new-material-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={materialDraft.cost}
                      onChange={(event) => {
                        const cost = event.target.value
                        setMaterialDraft((current) => ({ ...current, cost }))
                        setLine((current) => ({ ...current, manualCost: cost }))
                      }}
                    />
                  </Field>
                </div>
                <Button type="button" variant="outline" disabled={materialBusy} onClick={() => void createCatalogMaterial()}>
                  {materialBusy ? 'Creating…' : 'Create & use on recipe'}
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-line pt-4 dark:border-white/10">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">2. Recipe on this service</p>
            {(line.materialId || line.materialName) && !creatingMaterial ? (
              <p className="text-sm text-muted">
                Using <span className="font-medium text-ink">{line.materialName || 'material'}</span>
                {' · '}
                unit <span className="font-medium text-ink">{line.materialUnit}</span>
                {' · '}
                cost <span className="font-medium text-ink">${Number(line.manualCost || 0).toFixed(2)}</span>
              </p>
            ) : null}
            {creatingMaterial ? (
              <Alert variant="info" persistent>
                Unit and cost are set above when you create the material. Here you only set how much this
                service uses.
              </Alert>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field
                label="Qty per service unit"
                htmlFor="recipe-qty"
                hint={`How many ${line.materialUnit || 'units'} of material per 1 service unit.`}
              >
                <Input
                  leadingIcon={<Hash className="size-4" />}
                  id="recipe-qty"
                  type="number"
                  min="0"
                  step="0.01"
                  value={line.qtyPerUnit}
                  onChange={(event) => setLine({ ...line, qtyPerUnit: event.target.value })}
                />
              </Field>
              <Field label="Wastage %" htmlFor="recipe-waste" hint="Increases quantity only.">
                <Input
                  leadingIcon={<Percent className="size-4" />}
                  id="recipe-waste"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={line.wastagePercent}
                  onChange={(event) => setLine({ ...line, wastagePercent: event.target.value })}
                />
              </Field>
              {!creatingMaterial ? (
                <Field
                  label="Recipe cost override"
                  htmlFor="recipe-cost"
                  hint="Optional. Defaults from the material; used when the quote has no vendor rate."
                >
                  <Input
                    leadingIcon={<DollarSign className="size-4" />}
                    id="recipe-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.manualCost}
                    onChange={(event) => setLine({ ...line, manualCost: event.target.value })}
                  />
                </Field>
              ) : null}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={stageOpen}
        onClose={() => setStageOpen(false)}
        icon={<Layers3 className="size-5" />}
        title={editingStage ? 'Edit stage' : 'Add stage'}
        description="Name the stage and set its share of this service. Weights across the service add up to 100."
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setStageOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={saveStage} icon={<Check className="size-4" />}>
              {editingStage ? 'Save stage' : 'Add stage'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {stageError ? <Alert variant="error">{stageError}</Alert> : null}
          <Field label="Stage name" htmlFor="stage-name" requiredMark>
            <Input
              leadingIcon={<Layers3 className="size-4" />}
              id="stage-name"
              value={stageDraft.name}
              placeholder="Stage name"
              onChange={(event) => setStageDraft({ ...stageDraft, name: event.target.value })}
            />
          </Field>
          <Field label="Weight" htmlFor="stage-weight" requiredMark hint="A whole number from 1 to 100.">
            <Input
              leadingIcon={<Percent className="size-4" />}
              id="stage-weight"
              type="number"
              min="1"
              max="100"
              step="1"
              value={stageDraft.weight}
              onChange={(event) => setStageDraft({ ...stageDraft, weight: event.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </Stack>
  )
}
