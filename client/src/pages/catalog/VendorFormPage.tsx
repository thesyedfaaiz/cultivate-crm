import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Check,
  ClipboardList,
  Clock,
  DollarSign,
  FileText,
  Mail,
  MapPin,
  Package,
  Copy,
  Pencil,
  Phone,
  Plus,
  Ruler,
  Store,
  Trash2,
  User,
  Wallet,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  TableName,
  IconButton,
  Input,
  Modal,
  MultiSelect,
  PageHeader,
  RecordSkeleton,
  SearchableSelect,
  Select,
  Stack,
  Tabs,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/formatDate'
import { formatPhone, storedPhone } from '../../lib/phone'
import { newId } from '../../lib/id'
import { isRateStale } from '../../lib/vendorRates'
import { catalogService, organizationService } from '../../services'
import { collectPages, DEFAULT_PAGE_SIZE, rangeLabel } from '../../services/pagination'
import { useAuthStore } from '../../store/authStore'
import { type CatalogStatus, type MaterialRecord, type VendorRate } from '../../types/catalog'
import { CATALOG_STATUSES, VENDOR_CATEGORIES, materialPickerOption } from '../../lib/catalogLabels'
import type { LocationRecord } from '../../types/auth'
import { money } from '../../types/quote'
import { VendorPaymentsTab } from './VendorPaymentsTab'

interface RateRow {
  key: string
  materialId: string
  materialName: string
  locationId?: string
  rate: string
  stock: string
  unit: string
  rateUpdatedAt?: string
}

interface VendorForm {
  name: string
  contactName: string
  phone: string
  email: string
  locationIds: string[]
  categories: string[]
  status: CatalogStatus
  freightAmount: string
  notes: string
  rates: RateRow[]
}

const emptyForm = (): VendorForm => ({
  name: '',
  contactName: '',
  phone: '',
  email: '',
  locationIds: [],
  categories: [],
  status: 'active',
  freightAmount: '',
  notes: '',
  rates: [],
})

function blankRate(locationId?: string): RateRow {
  return {
    key: newId(),
    materialId: '',
    materialName: '',
    locationId,
    rate: '',
    stock: '0',
    unit: 'EA',
    rateUpdatedAt: undefined,
  }
}

/** A saved rate with no branch is copied onto every branch this vendor already serves. */
function rowsFromVendor(materials: VendorRate[], locationIds: string[]): RateRow[] {
  return materials.flatMap((item) => {
    const branches = item.locationId ? [item.locationId] : locationIds
    const targets = branches.length > 0 ? branches : [undefined]
    return targets.map((locationId) => ({
      key: locationId ? `${item._id ?? item.materialId}-${locationId}` : (item._id ?? item.materialId),
      materialId: item.materialId,
      materialName: item.materialName,
      locationId,
      rate: String(item.rate),
      stock: String(item.stock ?? 0),
      unit: item.unit || 'EA',
      rateUpdatedAt: item.rateUpdatedAt,
    }))
  })
}

function formatUpdated(value?: string) {
  return formatDate(value)
}

function ratesDiffer(previous: string, next: string) {
  return Number(previous || 0) !== Number(next || 0)
}

function rateMaterialOptions(catalog: MaterialRecord[], draft: RateRow) {
  const options = catalog
    .filter((item) => item.isActive || item._id === draft.materialId)
    .map((item) => materialPickerOption(item))
  if (draft.materialId && !options.some((item) => item.value === draft.materialId)) {
    options.unshift({
      value: draft.materialId,
      label: draft.materialName || 'Unknown material',
      description: '',
    })
  }
  return options
}

export function VendorFormPage() {
  const { vendorId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('vendors.manage')
  const canView = hasPermission('vendors.view')
  const canViewPayments = hasPermission('payments.view')
  const canSeeCatalog = hasPermission('catalog.view')
  const sessionLocations = useAuthStore((state) => state.locations)
  const [catalog, setCatalog] = useState<MaterialRecord[]>([])
  const [offices, setOffices] = useState<LocationRecord[]>([])
  const [staleDays, setStaleDays] = useState(30)
  const [form, setForm] = useState<VendorForm>(emptyForm())
  const [rateBranch, setRateBranch] = useState('')
  const [ratePage, setRatePage] = useState(1)
  const [copyFrom, setCopyFrom] = useState('')
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const { dirty: vendorDirty, syncBaseline: syncVendorBaseline } = useFormDirty(form)
  const [rateOpen, setRateOpen] = useState(false)
  const [rateDraft, setRateDraft] = useState<RateRow>(blankRate())
  const [rateError, setRateError] = useState('')
  const editingRate = form.rates.some((row) => row.key === rateDraft.key)

  useEffect(() => {
    if (!canView && !canManage) return
    let cancelled = false
    setReady(false)
    setLoadError('')
    const materialsRequest = canSeeCatalog
      ? collectPages((paging) => catalogService.listMaterials({ activeOnly: false, ...paging }))
      : Promise.resolve([] as MaterialRecord[])
    void Promise.all([
      materialsRequest,
      organizationService.get().catch(() => null),
      organizationService.listLocations().catch(() => null),
      vendorId ? catalogService.getVendor(vendorId) : Promise.resolve(null),
    ])
      .then(([materials, org, locationList, vendor]) => {
        if (cancelled) return
        setCatalog(materials)
        setOffices(
          locationList ??
            sessionLocations.map((location) => ({
              _id: location.id,
              name: location.name,
              isActive: true,
              address: location.city ? { city: location.city, state: location.state } : undefined,
            })),
        )
        setStaleDays(org?.settings?.rateStaleDays ?? 30)
        if (vendor) {
          const locationIds = vendor.locationIds ?? []
          setRateBranch(locationIds[0] ?? '')
          setCopyFrom(locationIds[1] ?? '')
          setForm({
            name: vendor.name,
            contactName: vendor.contactName ?? '',
            phone: formatPhone(vendor.phone),
            email: vendor.email ?? '',
            locationIds,
            categories: vendor.categories ?? [],
            status: vendor.status ?? (vendor.isActive ? 'active' : 'inactive'),
            freightAmount: vendor.freightAmount ? String(vendor.freightAmount) : '',
            notes: vendor.notes ?? '',
            rates: rowsFromVendor(vendor.materials, locationIds),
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
  }, [canView, canManage, canSeeCatalog, vendorId, sessionLocations])

  useEffect(() => {
    if (!ready) return
    syncVendorBaseline(form)
    // Baseline only when the page finishes loading a vendor (or blank create form).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, vendorId, syncVendorBaseline])

  const materialName = (row: RateRow) =>
    catalog.find((item) => item._id === row.materialId)?.name || row.materialName || 'Unknown material'

  const branchOptions = useMemo(() => {
    const active = offices.filter((office) => office.isActive !== false)
    const missing = form.locationIds.filter((id) => !active.some((office) => office._id === id))
    return [
      ...active.map((office) => ({
        value: office._id,
        label: office.address?.city ? `${office.name} · ${office.address.city}` : office.name,
      })),
      ...missing.map((id) => ({
        value: id,
        label: offices.find((office) => office._id === id)?.name || 'Current branch',
      })),
    ]
  }, [offices, form.locationIds])

  const categoryOptions = useMemo(() => {
    const extra = form.categories.filter((category) => !VENDOR_CATEGORIES.includes(category as (typeof VENDOR_CATEGORIES)[number]))
    return [...VENDOR_CATEGORIES, ...extra].map((category) => ({ value: category, label: category }))
  }, [form.categories])

  const columns: Array<DataTableColumn<RateRow>> = useMemo(
    () => [
      {
        id: 'material',
        header: 'Material',
        className: 'w-[38%]',
        cell: (row) => <TableName name={materialName(row)} />,
      },
      {
        id: 'rate',
        header: 'Rate',
        className: 'whitespace-nowrap',
        cell: (row) => (
          <span className="inline-flex items-center gap-2">
            {money(Number(row.rate || 0))}
            {isRateStale(row.rateUpdatedAt, staleDays) ? (
              <Badge variant="orange" icon={<Clock className="size-3" />}>
                Old rate
              </Badge>
            ) : null}
          </span>
        ),
      },
      {
        id: 'stock',
        header: 'Stock',
        className: 'whitespace-nowrap',
        cell: (row) => Number(row.stock || 0).toLocaleString('en-US'),
      },
      {
        id: 'unit',
        header: 'Unit',
        className: 'whitespace-nowrap',
        cell: (row) => row.unit,
      },
      {
        id: 'updated',
        header: 'Last updated',
        className: 'w-[8.5rem] whitespace-nowrap',
        cell: (row) => formatUpdated(row.rateUpdatedAt),
      },
      ...(canManage
        ? [
            {
              id: 'actions',
              header: '',
              headerClassName: 'w-24',
              className: 'w-24',
              cell: (row: RateRow) => (
                <div className="flex justify-end gap-1">
                  <IconButton aria-label={`Edit ${materialName(row)} rate`} onClick={() => openRate(row)}>
                    <Pencil className="size-3.5" />
                  </IconButton>
                  <IconButton
                    aria-label={`Remove ${materialName(row)} rate`}
                    tone="danger"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        rates: current.rates.filter((item) => item.key !== row.key),
                      }))
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </IconButton>
                </div>
              ),
            },
          ]
        : []),
    ],
    [catalog, staleDays, canManage],
  )

  const branchRates = useMemo(
    () => form.rates.filter((row) => row.locationId === rateBranch),
    [form.rates, rateBranch],
  )
  const ratePageCount = Math.max(1, Math.ceil(branchRates.length / DEFAULT_PAGE_SIZE))
  const visibleRatePage = Math.min(ratePage, ratePageCount)

  useEffect(() => {
    setRatePage(1)
  }, [rateBranch])

  useEffect(() => {
    setRatePage((current) => Math.min(current, ratePageCount))
  }, [ratePageCount])

  function openRate(row?: RateRow) {
    if (!row && !rateBranch) return
    const material = row ? catalog.find((item) => item._id === row.materialId) : undefined
    setRateDraft(
      row ?? {
        ...blankRate(rateBranch),
        unit: material?.defaultUnit ?? '',
      },
    )
    setRateError('')
    setRateOpen(true)
  }

  function applyMaterial(materialId: string) {
    const material = catalog.find((item) => item._id === materialId)
    setRateDraft((current) => ({
      ...current,
      materialId,
      materialName: material?.name ?? current.materialName,
      unit: material?.defaultUnit ?? current.unit,
      rate: current.rate || (material ? String(material.manualCost) : ''),
    }))
  }

  function saveRate() {
    if (!rateDraft.materialId) {
      setRateError('Choose a material.')
      return
    }
    if (!rateDraft.locationId) {
      setRateError('Choose a branch before adding a rate.')
      return
    }
    const duplicate = form.rates.some(
      (row) =>
        row.materialId === rateDraft.materialId &&
        row.locationId === rateDraft.locationId &&
        row.key !== rateDraft.key,
    )
    if (duplicate) {
      setRateError('This branch already has a rate for that material.')
      return
    }
    setForm((current) => {
      const previous = current.rates.find((row) => row.key === rateDraft.key)
      const nextRow =
        !previous || ratesDiffer(previous.rate, rateDraft.rate)
          ? { ...rateDraft, rateUpdatedAt: new Date().toISOString() }
          : rateDraft
      const exists = Boolean(previous)
      return {
        ...current,
        rates: exists
          ? current.rates.map((row) => (row.key === nextRow.key ? nextRow : row))
          : [...current.rates, nextRow],
      }
    })
    if (!form.rates.some((row) => row.key === rateDraft.key)) {
      const nextCount = branchRates.length + 1
      setRatePage(Math.max(1, Math.ceil(nextCount / DEFAULT_PAGE_SIZE)))
    }
    setRateOpen(false)
  }

  function copyBranchRates() {
    const source = form.locationIds.includes(copyFrom) && copyFrom !== rateBranch
      ? copyFrom
      : form.locationIds.find((id) => id !== rateBranch)
    if (!source || !rateBranch) return
    setForm((current) => {
      const taken = new Set(
        current.rates.filter((row) => row.locationId === rateBranch).map((row) => row.materialId),
      )
      const additions = current.rates
        .filter((row) => row.locationId === source && row.materialId && !taken.has(row.materialId))
        .map((row) => ({
          ...row,
          key: newId(),
          locationId: rateBranch,
          rateUpdatedAt: new Date().toISOString(),
        }))
      if (additions.length === 0) return current
      return { ...current, rates: [...current.rates, ...additions] }
    })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!vendorDirty) return
    setFormError('')
    if (form.locationIds.length === 0) {
      setFormError('Choose at least one branch.')
      return
    }
    if (form.categories.length === 0) {
      setFormError('Choose at least one category.')
      return
    }
    if (form.rates.some((row) => !row.materialId || !row.locationId)) {
      setFormError('Each rate needs a material and a branch.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        contactName: form.contactName.trim() || undefined,
        phone: storedPhone(form.phone),
        email: form.email.trim(),
        locationIds: form.locationIds,
        categories: form.categories,
        status: form.status,
        freightAmount: Number(form.freightAmount || 0),
        notes: form.notes.trim() || undefined,
        isActive: form.status !== 'inactive',
        materials: form.rates.map((row) => ({
          materialId: row.materialId,
          locationId: row.locationId,
          rate: Number(row.rate || 0),
          stock: Number(row.stock || 0),
          ...(row.unit ? { unit: row.unit } : {}),
        })),
      }
      if (vendorId) await catalogService.updateVendor(vendorId, payload)
      else await catalogService.createVendor(payload)
      navigate('/app/vendors')
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (!canView && !canManage) {
    return (
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.vendors]}
        title="Vendors"
        description="You do not have permission to view vendors."
      />
    )
  }

  if (!ready) {
    const title = vendorId ? 'Vendor' : 'Add vendor'
    return (
      <RecordSkeleton
        layout="form"
        breadcrumbs={[crumb.crm, crumb.vendors, crumb.here(title)]}
        icon={<Store className="size-5" />}
        title={title}
        description="Set the branches this vendor supplies, the delivery charge, and the rates for catalog materials."
      />
    )
  }

  if (loadError) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.vendors, crumb.here('Vendor')]}
          title="Vendor"
          description="This vendor could not be opened."
        />
        <Alert variant="error">{loadError}</Alert>
        <div>
          <Button type="button" variant="outline" onClick={() => navigate('/app/vendors')}>
            Back to vendors
          </Button>
        </div>
      </Stack>
    )
  }

  const requestedTab = searchParams.get('tab')
  const tab = !vendorId
    ? 'details'
    : requestedTab === 'materials'
      ? 'materials'
      : requestedTab === 'payments' && canViewPayments
        ? 'payments'
        : 'details'
  const title = !vendorId ? 'Add vendor' : form.name.trim() || 'Vendor'
  const description = !vendorId
    ? 'Set the branches this vendor supplies, the delivery charge, and the rates for catalog materials.'
    : tab === 'payments'
      ? 'Money paid to this vendor. Not linked to a project.'
      : tab === 'materials'
        ? canManage
          ? 'Branch prices used when a quote line picks this vendor.'
          : 'Branch prices for this vendor. You cannot edit them.'
        : canManage
          ? 'Contact, branches, and how this vendor is used on quotes.'
          : 'Vendor details are read-only.'
  const paymentOffices = form.locationIds.map((id) => ({
    id,
    name: offices.find((office) => office._id === id)?.name || 'Branch',
  }))
  const showDetails = !vendorId || tab === 'details'
  const showMaterials = !vendorId || tab === 'materials'

  function selectTab(next: string) {
    const params = new URLSearchParams(searchParams)
    if (next === 'details') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.vendors, crumb.here(title)]}
        icon={<Store className="size-5" />}
        title={title}
        description={description}
        actions={
          tab === 'payments' ? (
            <Button type="button" variant="outline" onClick={() => navigate('/app/vendors')}>
              Back
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" disabled={saving} onClick={() => navigate('/app/vendors')}>
                {canManage ? 'Cancel' : 'Back'}
              </Button>
              {canManage ? (
                <Button type="submit" form="vendor-form" disabled={saving || !vendorDirty}>
                  <Check className="size-4" />
                  {saving ? 'Saving…' : 'Save vendor'}
                </Button>
              ) : null}
            </>
          )
        }
      />
      {vendorId ? (
        <Tabs
          value={tab}
          onChange={selectTab}
          items={[
            { id: 'details', label: 'Details', icon: <ClipboardList className="size-4" /> },
            { id: 'materials', label: 'Materials', icon: <Package className="size-4" />, count: form.rates.length },
            ...(canViewPayments
              ? [{ id: 'payments', label: 'Payments', icon: <Wallet className="size-4" /> }]
              : []),
          ]}
        />
      ) : null}
      {tab === 'payments' && vendorId ? (
        <VendorPaymentsTab vendorId={vendorId} vendorName={form.name.trim() || 'this vendor'} offices={paymentOffices} />
      ) : null}
      {tab === 'payments' ? null : (
      <form id="vendor-form" className="cultivate-reveal space-y-5" onSubmit={onSubmit}>
        {formError ? <Alert variant="error">{formError}</Alert> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {showDetails ? (
            <>
            <Field label="Vendor name" htmlFor="vendor-name" requiredMark>
              <Input
                leadingIcon={<Store className="size-4" />}
                id="vendor-name"
                required
                disabled={!canManage}
                value={form.name}
                placeholder="Enter vendor name"
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label="Contact person" htmlFor="vendor-contact">
              <Input
                leadingIcon={<User className="size-4" />}
                id="vendor-contact"
                disabled={!canManage}
                value={form.contactName}
                placeholder="Enter contact person"
                onChange={(event) => setForm({ ...form, contactName: event.target.value })}
              />
            </Field>
            <Field label="Phone" htmlFor="vendor-phone">
              <Input
                leadingIcon={<Phone className="size-4" />}
                id="vendor-phone"
                disabled={!canManage}
                value={form.phone}
                placeholder="Enter phone number"
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                onBlur={() => setForm((current) => ({ ...current, phone: formatPhone(current.phone) }))}
              />
            </Field>
            <Field label="Email" htmlFor="vendor-email">
              <Input
                leadingIcon={<Mail className="size-4" />}
                id="vendor-email"
                type="email"
                disabled={!canManage}
                value={form.email}
                placeholder="Enter email address"
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
            <Field label="Branches" htmlFor="vendor-branches" requiredMark>
              <MultiSelect
                leadingIcon={<MapPin className="size-4" />}
                id="vendor-branches"
                minSelected={1}
                disabled={!canManage}
                placeholder="Select branches"
                value={form.locationIds}
                onChange={(locationIds) => {
                  setForm((current) => ({
                    ...current,
                    locationIds,
                    rates: current.rates.filter(
                      (row) => !row.locationId || locationIds.includes(row.locationId),
                    ),
                  }))
                  setRateBranch((current) =>
                    locationIds.includes(current) ? current : (locationIds[0] ?? ''),
                  )
                }}
                options={branchOptions}
              />
            </Field>
            <Field label="Category" htmlFor="vendor-categories" requiredMark>
              <MultiSelect
                id="vendor-categories"
                minSelected={1}
                disabled={!canManage}
                placeholder="Select categories"
                value={form.categories}
                onChange={(categories) => setForm({ ...form, categories })}
                options={categoryOptions}
              />
            </Field>
            <Field label="Status" htmlFor="vendor-status">
              <Select
                id="vendor-status"
                disabled={!canManage}
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value as CatalogStatus })}
              >
                {CATALOG_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Delivery charge"
              htmlFor="vendor-freight"
              hint="Added once on a quote line when any material uses this vendor."
            >
              <Input
                leadingIcon={<DollarSign className="size-4" />}
                id="vendor-freight"
                disabled={!canManage}
                type="number"
                min="0"
                step="0.01"
                value={form.freightAmount}
                placeholder="0.00"
                onChange={(event) => setForm({ ...form, freightAmount: event.target.value })}
              />
            </Field>
            <Field label="Notes" htmlFor="vendor-notes" className="sm:col-span-2 lg:col-span-4">
              <Textarea
                leadingIcon={<FileText className="size-4" />}
                id="vendor-notes"
                disabled={!canManage}
                value={form.notes}
                placeholder="Delivery days, payment terms, and anything else the estimator should know."
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </Field>
            </>
            ) : null}
            {showMaterials ? (
            <div className="space-y-3 sm:col-span-2 lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {form.locationIds.map((id) => {
                    const count = form.rates.filter((row) => row.locationId === id).length
                    const name = offices.find((office) => office._id === id)?.name || 'Branch'
                    return (
                      <Button
                        key={id}
                        type="button"
                        size="sm"
                        variant={id === rateBranch ? 'primary' : 'outline'}
                        onClick={() => setRateBranch(id)}
                      >
                        {name} · {count}
                      </Button>
                    )
                  })}
                </div>
                {canManage && form.locationIds.filter((id) => id !== rateBranch).length > 0 ? (
                  <div className="flex items-center gap-2">
                    <Select
                      id="vendor-copy-from"
                      className="w-44"
                      value={
                        form.locationIds.includes(copyFrom) && copyFrom !== rateBranch
                          ? copyFrom
                          : (form.locationIds.find((id) => id !== rateBranch) ?? '')
                      }
                      onChange={(event) => setCopyFrom(event.target.value)}
                    >
                      {form.locationIds
                        .filter((id) => id !== rateBranch)
                        .map((id) => (
                          <option key={id} value={id}>
                            {offices.find((office) => office._id === id)?.name || 'Branch'}
                          </option>
                        ))}
                    </Select>
                    <Button type="button" size="sm" variant="outline" onClick={copyBranchRates}>
                      <Copy className="size-3.5" />
                      Copy rates
                    </Button>
                  </div>
                ) : null}
              </div>
              <DataTable
                columns={columns}
                data={branchRates.slice(
                  (visibleRatePage - 1) * DEFAULT_PAGE_SIZE,
                  visibleRatePage * DEFAULT_PAGE_SIZE,
                )}
                getRowId={(row) => row.key}
                emptyIcon={<Package className="size-5" />}
                emptyMessage={
                  rateBranch
                    ? 'No rates at this branch yet.'
                    : 'Choose a branch before adding rates.'
                }
                pagination={
                  branchRates.length > 0
                    ? {
                        page: visibleRatePage,
                        pageCount: ratePageCount,
                        totalLabel: rangeLabel(visibleRatePage, DEFAULT_PAGE_SIZE, branchRates.length),
                        onChange: setRatePage,
                      }
                    : undefined
                }
              />
              {canManage ? (
                <Button type="button" variant="ghost" onClick={() => openRate()} disabled={!rateBranch}>
                  <Plus className="size-4" />
                  Add material
                </Button>
              ) : null}
            </div>
            ) : null}
          </div>
      </form>
      )}

      <Modal
        open={rateOpen}
        onClose={() => setRateOpen(false)}
        icon={<DollarSign className="size-5" />}
        title={editingRate ? 'Edit rate' : 'Add material'}
        description="This price is only for the branch you have open. The quote keeps the rate you pick, even if this number changes later."
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setRateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={saveRate} icon={<Check className="size-4" />}>
              {editingRate ? 'Save rate' : 'Add material'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {rateError ? <Alert variant="error">{rateError}</Alert> : null}
          {catalog.length === 0 ? (
            <Alert variant="info" persistent>
              Add a material in the catalog before attaching a vendor rate.
            </Alert>
          ) : null}
          <Field label="Material" htmlFor="rate-material" requiredMark>
            <SearchableSelect
              leadingIcon={<Package className="size-4" />}
              id="rate-material"
              value={rateDraft.materialId}
              onChange={(next) => applyMaterial(next)}
              placeholder="Select material"
              searchPlaceholder="Search materials"
              emptyLabel="Select material"
              emptyText="No materials match"
              options={rateMaterialOptions(catalog, rateDraft)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Rate" htmlFor="rate-amount" requiredMark>
              <Input
                leadingIcon={<DollarSign className="size-4" />}
                id="rate-amount"
                type="number"
                min="0"
                step="0.01"
                value={rateDraft.rate}
                onChange={(event) => setRateDraft({ ...rateDraft, rate: event.target.value })}
              />
            </Field>
            <Field label="Stock" htmlFor="rate-stock">
              <Input
                leadingIcon={<Package className="size-4" />}
                id="rate-stock"
                type="number"
                min="0"
                step="1"
                value={rateDraft.stock}
                onChange={(event) => setRateDraft({ ...rateDraft, stock: event.target.value })}
              />
            </Field>
            <Field label="Unit" htmlFor="rate-unit" hint="Taken from the material. A branch cannot change it.">
              <Input
                leadingIcon={<Ruler className="size-4" />}
                id="rate-unit"
                value={rateDraft.unit}
                disabled
                readOnly
              />
            </Field>
          </div>
        </div>
      </Modal>
    </Stack>
  )
}
