import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AlertTriangle,
  Calculator,
  Calendar,
  Check,
  Tag,
  DollarSign,
  Eye,
  FileSignature,
  FileText,
  HardHat,
  Hash,
  Layers3,
  MapPin,
  Package,
  Pencil,
  Percent,
  Plus,
  Ruler,
  Save,
  Send,
  Trash2,
  User,
} from 'lucide-react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  IconButton,
  Input,
  Drawer,
  MultiSelect,
  PageHeader,
  Panel,
  RecordSkeleton,
  SearchableSelect,
  SegmentedControl,
  Select,
  Stack,
  TableName,
  Textarea,
  Toggle,
  Tooltip,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { newId } from '../../lib/id'
import {
  WORK_CATALOG,
  allowedLineKinds,
  isLumpSumWork,
  quoteLinePriceError,
  serviceFitsWork,
  workTypeDefinition,
  type ProjectSubtypeId,
  type WorkTypeId,
} from '../../lib/workCatalog'
import { isRateStale, vendorOffers, withVendorFreight } from '../../lib/vendorRates'
import { collectPages } from '../../services/pagination'
import {
  catalogService,
  clientsService,
  contractsService,
  organizationService,
  quotesService,
} from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { ClientRecord } from '../../types/client'
import type { MaterialRecord, ServiceRecord, VendorRecord } from '../../types/catalog'
import {
  emptyQuoteLine,
  marginOnSellPercent,
  money,
  profitOnCostPercent,
  sellTotalBeforeDiscount,
  targetMarkupFromLine,
  toQuotePayload,
  unitSellBeforeDiscount,
  type QuoteLine,
  type QuoteLineKind,
  type QuotePreview,
  type QuoteSettings,
  type QuoteStatus,
} from '../../types/quote'

type BuilderLine = QuoteLine & { key: string }

function roundTaxPercent(value: number) {
  if (!Number.isFinite(value)) return null
  const rounded = Math.round(value * 100) / 100
  if (rounded < 0 || rounded > 100) return null
  return rounded
}

function sameTaxPercent(left: number, right: number) {
  return Math.round(left * 100) === Math.round(right * 100)
}

function formatTaxPercent(value: number) {
  const rounded = roundTaxPercent(value) ?? value
  return Number(rounded.toFixed(2)).toString()
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function addDaysIso(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function newLineKey() {
  return newId()
}

function createBuilderLine(kind: QuoteLineKind = 'simple'): BuilderLine {
  return { ...emptyQuoteLine(kind), key: newLineKey() }
}

function lineKindLabel(kind: QuoteLineKind) {
  switch (kind) {
    case 'simple':
      return 'Service'
    case 'material':
      return 'Material'
    case 'custom':
      return 'Custom service'
    default:
      return kind
  }
}

/** Map a saved/API line into builder state with pre-discount sell fields. */
function toBuilderLine(line: QuoteLine, workType: WorkTypeId): BuilderLine {
  const marginMode: QuoteLine['marginMode'] =
    line.kind === 'material' ? 'margin_percent' : 'sell'
  // Server stores unitSell post-discount; rebuild pre-discount sell for the form/payload.
  const sellBefore = sellTotalBeforeDiscount({
    ...line,
    sellTotalInput: undefined,
  })
  const mapped: BuilderLine = {
    ...emptyQuoteLine(line.kind),
    ...line,
    key: line._id ?? newLineKey(),
    marginMode,
    marginPercentInput: line.kind === 'material' ? targetMarkupFromLine(line) : undefined,
    sellTotalInput: marginMode === 'sell' ? sellBefore : undefined,
    unitSell:
      marginMode === 'sell'
        ? line.quantity > 0
          ? Number((sellBefore / line.quantity).toFixed(2))
          : sellBefore
        : line.unitSell,
    sellBeforeDiscount: sellBefore,
  }
  return isLumpSumWork(workType) ? lumpLine(mapped) : mapped
}

function lumpLine(line: BuilderLine): BuilderLine {
  const quantity = 1
  const sellTotal = sellTotalBeforeDiscount({ ...line, quantity })
  const discount =
    line.discountType === 'percent'
      ? (sellTotal * (line.discountValue || 0)) / 100
      : line.discountType === 'amount'
        ? line.discountValue || 0
        : 0
  return {
    ...line,
    kind: line.kind === 'custom' ? 'custom' : 'simple',
    unit: 'LS',
    quantity,
    materials: [],
    marginMode: 'sell',
    unitSell: sellTotal,
    sellTotalInput: sellTotal,
    sellBeforeDiscount: sellTotal,
    lineCost: Number((line.unitCost * quantity).toFixed(2)),
    lineSell: Number(Math.max(0, sellTotal - discount).toFixed(2)),
  }
}

function applyServiceToLine(
  line: BuilderLine,
  service: ServiceRecord,
  overheadPercent: number,
): BuilderLine {
  const kind: QuoteLineKind = service.pricingMode === 'material' ? 'material' : 'simple'

  return {
    ...line,
    kind,
    serviceId: service._id,
    name: service.name,
    description: service.description ?? '',
    unit: service.unit,
    unitCost: service.costPrice ?? 0,
    unitSell: service.sellPrice ?? 0,
    overheadPercent,
    materials:
      kind === 'material'
        ? [
            ...(service.recipe ?? []).map((item) => ({
              materialId: item.materialId,
              materialName: item.materialName,
              qtyPerUnit: item.qtyPerUnit,
              materialUnit: item.materialUnit || 'EA',
              wastagePercent: item.wastagePercent || 0,
              rate: item.manualCost || 0,
              rateSource: 'manual' as const,
              added: false,
            })),
            ...(line.materials ?? []).filter((item) => item.added),
          ]
        : [],
    marginMode: kind === 'material' ? 'margin_percent' : 'sell',
    marginPercentInput: kind === 'material' ? 40 : undefined,
    sellTotalInput:
      kind === 'material'
        ? undefined
        : Number(((service.sellPrice ?? 0) * (line.quantity || 1)).toFixed(2)),
  }
}

export function QuoteBuilderPage() {
  const { quoteId } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const flash = useRef(location.state as { notice?: string; error?: string } | null)
  const locations = useAuthStore((state) => state.locations)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canCreate = hasPermission('quotes.create')
  const canUpdate = hasPermission('quotes.update')
  const canSend = hasPermission('quotes.send')
  const canManageContracts = hasPermission('contracts.manage')
  const canSetDefaultTax = hasPermission('org.update')

  const [clients, setClients] = useState<ClientRecord[]>([])
  const [services, setServices] = useState<ServiceRecord[]>([])
  const [catalogMaterials, setCatalogMaterials] = useState<MaterialRecord[]>([])
  const [vendors, setVendors] = useState<VendorRecord[]>([])
  const [settings, setSettings] = useState<QuoteSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const [quoteNumber, setQuoteNumber] = useState<string | null>(null)
  const [status, setStatus] = useState<QuoteStatus>('draft')
  const [needsApproval, setNeedsApproval] = useState(false)
  const [linkedContractId, setLinkedContractId] = useState<string | null>(null)

  const [clientId, setClientId] = useState(params.get('clientId') ?? '')
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '')
  const [savedLocationName, setSavedLocationName] = useState('')
  const [title, setTitle] = useState('')
  const [workType, setWorkType] = useState<WorkTypeId>('outdoor')
  const [projectTypes, setProjectTypes] = useState<ProjectSubtypeId[]>(['landscaping'])
  const [quoteDate, setQuoteDate] = useState(todayIso())
  const [validUntil, setValidUntil] = useState(addDaysIso(30))
  const [taxPercent, setTaxPercent] = useState(8)
  const [designAvailable, setDesignAvailable] = useState(false)
  const [designChoiceSet, setDesignChoiceSet] = useState(!quoteId)
  const [extraMaterialId, setExtraMaterialId] = useState('')
  const [extraMaterialQty, setExtraMaterialQty] = useState('1')
  const [savingDefaultTax, setSavingDefaultTax] = useState(false)
  const [defaultTaxMessage, setDefaultTaxMessage] = useState('')
  const [defaultTaxError, setDefaultTaxError] = useState('')
  const [notes, setNotes] = useState('')
  const [terms, setTerms] = useState('Net 30')
  const [lines, setLines] = useState<BuilderLine[]>([])
  const [preview, setPreview] = useState<QuotePreview | null>(null)

  const [lineModalOpen, setLineModalOpen] = useState(false)
  const [lineDrawerTab, setLineDrawerTab] = useState<'details' | 'materials' | 'extras'>(
    'details',
  )
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draftLine, setDraftLine] = useState<BuilderLine>(createBuilderLine('simple'))
  const [lineModalError, setLineModalError] = useState('')

  const isEdit = Boolean(quoteId)

  useEffect(() => {
    async function boot() {
      setLoading(true)
      setDefaultTaxMessage('')
      setDefaultTaxError('')
      try {
        const [clientList, serviceList, quoteSettings] = await Promise.all([
          collectPages((paging) => clientsService.list(paging)),
          collectPages((paging) => catalogService.listServices(paging)),
          quotesService.getSettings(),
        ])
        setClients(clientList)
        setServices(serviceList)
        setSettings(quoteSettings)
        try {
          setVendors(
            await collectPages((paging) => catalogService.listVendors({ activeOnly: true, ...paging })),
          )
        } catch {
          setVendors([])
        }
        try {
          setCatalogMaterials(
            await collectPages((paging) => catalogService.listMaterials({ activeOnly: true, ...paging })),
          )
        } catch {
          setCatalogMaterials([])
        }
        setTaxPercent(quoteSettings.taxPercent)
        setTerms(quoteSettings.defaultPaymentTerms)
        setValidUntil(addDaysIso(quoteSettings.quoteValidityDays))

        if (quoteId) {
          const quote = await quotesService.get(quoteId)
          setQuoteNumber(quote.quoteNumber)
          setStatus(quote.status)
          setNeedsApproval(quote.needsApproval)
          setClientId(typeof quote.clientId === 'string' ? quote.clientId : quote.clientId._id)
          setLocationId(
            typeof quote.locationId === 'string' ? quote.locationId : quote.locationId._id,
          )
          setSavedLocationName(typeof quote.locationId === 'string' ? '' : quote.locationId.name)
          setTitle(quote.title)
          setWorkType(quote.workType)
          setProjectTypes(quote.projectTypes ?? [])
          setQuoteDate(quote.quoteDate ? quote.quoteDate.slice(0, 10) : todayIso())
          setValidUntil(quote.validUntil ? quote.validUntil.slice(0, 10) : addDaysIso(30))
          setTaxPercent(quote.taxPercent)
          if (typeof quote.designAvailable === 'boolean') {
            setDesignAvailable(quote.designAvailable)
            setDesignChoiceSet(true)
          } else {
            setDesignAvailable(false)
            setDesignChoiceSet(false)
          }
          setNotes(quote.notes ?? '')
          setTerms(quote.terms ?? quoteSettings.defaultPaymentTerms)
          setLines(quote.lines.map((line) => toBuilderLine(line, quote.workType)))
          try {
            const linked = await contractsService.list({ quoteId, page: 1, pageSize: 1 })
            setLinkedContractId(linked.items[0]?._id ?? null)
          } catch {
            setLinkedContractId(null)
          }
        } else if (params.get('clientId')) {
          setLinkedContractId(null)
          const selected = clientList.find((item) => item._id === params.get('clientId'))
          if (selected) {
            setClientId(selected._id)
            const loc =
              typeof selected.locationId === 'string'
                ? selected.locationId
                : selected.locationId._id
            setLocationId(loc)
            setSavedLocationName(typeof selected.locationId === 'string' ? '' : selected.locationId.name)
            setTitle(`${selected.name} — Quote`)
          }
        } else {
          setLinkedContractId(null)
        }
        if (flash.current?.notice) setNotice(flash.current.notice)
        if (flash.current?.error) setError(flash.current.error)
        else setError('')
        flash.current = null
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
        setReadyFor(quoteId ?? 'new')
      }
    }
    void boot()
  }, [quoteId, reloadKey])

  const selectedWork = workTypeDefinition(workType)
  const lumpQuote = selectedWork?.price === 'lump'
  const subtypeOptions = selectedWork?.projectTypes ?? []

  function chooseWorkType(next: WorkTypeId) {
    const work = workTypeDefinition(next)
    const nextTypes = work && work.projectTypes.length ? [work.projectTypes[0]!.id] : []
    const allowed = new Set(allowedLineKinds(next))
    setWorkType(next)
    setProjectTypes(nextTypes)
    setLines((current) =>
      current
        .filter((line) => {
          if (!allowed.has(line.kind)) return false
          if (!line.serviceId) return true
          const service = services.find((item) => item._id === line.serviceId)
          return service ? serviceFitsWork(service, next, nextTypes) : false
        })
        .map((line) => (isLumpSumWork(next) ? lumpLine(line) : line)),
    )
  }

  function changeProjectTypes(next: ProjectSubtypeId[]) {
    setProjectTypes(next)
    setLines((current) =>
      current.filter((line) => {
        if (!line.serviceId) return true
        const service = services.find((item) => item._id === line.serviceId)
        return service ? serviceFitsWork(service, workType, next) : false
      }),
    )
  }

  const quoteForm = useMemo(
    () => ({
      clientId,
      locationId,
      title,
      workType,
      projectTypes,
      quoteDate,
      validUntil,
      taxPercent,
      designAvailable,
      designChoiceSet,
      notes,
      terms,
      lines,
    }),
    [
      clientId,
      locationId,
      title,
      workType,
      projectTypes,
      quoteDate,
      validUntil,
      taxPercent,
      designAvailable,
      designChoiceSet,
      notes,
      terms,
      lines,
    ],
  )
  const { dirty: quoteDirty, syncBaseline: syncQuoteBaseline } = useFormDirty(quoteForm)

  useEffect(() => {
    if (loading || readyFor === null) return
    syncQuoteBaseline(quoteForm)
    // Only re-baseline when a quote finishes loading, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, readyFor, syncQuoteBaseline])

  const payloadBase = useMemo(
    () => ({
      clientId,
      locationId,
      title,
      workType,
      projectTypes,
      quoteDate: new Date(quoteDate).toISOString(),
      validUntil: new Date(validUntil).toISOString(),
      taxPercent,
      ...(designChoiceSet ? { designAvailable } : {}),
      notes,
      terms,
      lines,
    }),
    [
      clientId,
      locationId,
      title,
      workType,
      projectTypes,
      quoteDate,
      validUntil,
      taxPercent,
      designAvailable,
      designChoiceSet,
      notes,
      terms,
      lines,
    ],
  )

  useEffect(() => {
    if (!clientId || !locationId || !title || lines.length === 0) return
    const handle = window.setTimeout(() => {
      void quotesService
        .preview(toQuotePayload({ ...payloadBase, status: 'draft' }))
        .then(setPreview)
        .catch(() => undefined)
    }, 350)
    return () => window.clearTimeout(handle)
  }, [payloadBase])

  function changeTaxPercent(value: string) {
    setTaxPercent(Number(value || 0))
    setDefaultTaxMessage('')
    setDefaultTaxError('')
  }

  async function saveDefaultTax() {
    const next = roundTaxPercent(taxPercent)
    if (!canSetDefaultTax || next === null) return
    setSavingDefaultTax(true)
    setDefaultTaxError('')
    setDefaultTaxMessage('')
    try {
      const updated = await organizationService.update({ settings: { taxPercent: next } })
      const saved = roundTaxPercent(updated.settings?.taxPercent ?? next) ?? next
      setSettings((current) => (current ? { ...current, taxPercent: saved } : current))
      setTaxPercent((current) => (sameTaxPercent(current, next) ? saved : current))
      setDefaultTaxMessage(`Saved. New quotes will open at ${formatTaxPercent(saved)}%.`)
    } catch (err) {
      setDefaultTaxError(getErrorMessage(err))
    } finally {
      setSavingDefaultTax(false)
    }
  }

  function openAddLine(kind: QuoteLineKind) {
    setEditingKey(null)
    const created = createBuilderLine(kind)
    setDraftLine(isLumpSumWork(workType) ? lumpLine(created) : created)
    setLineModalError('')
    setLineDrawerTab('details')
    setLineModalOpen(true)
  }

  function openEditLine(line: BuilderLine) {
    setEditingKey(line.key)
    const sellMode = line.kind !== 'material'
    const sellBefore = sellMode ? sellTotalBeforeDiscount(line) : undefined
    const copy: BuilderLine = {
      ...line,
      materials: (line.materials ?? []).map((item) => ({ ...item })),
      extras: (line.extras ?? []).map((item) => ({ ...item })),
      marginMode: line.kind === 'material' ? 'margin_percent' : line.marginMode ?? 'sell',
      marginPercentInput:
        line.kind === 'material' ? targetMarkupFromLine(line) : line.marginPercentInput,
      ...(sellMode && sellBefore !== undefined
        ? {
            sellTotalInput: sellBefore,
            sellBeforeDiscount: sellBefore,
            unitSell: unitSellBeforeDiscount({ ...line, sellTotalInput: sellBefore }),
          }
        : {}),
    }
    setDraftLine(isLumpSumWork(workType) ? lumpLine(copy) : copy)
    setLineModalError('')
    setLineDrawerTab(
      line.kind === 'material' && !isLumpSumWork(workType) ? 'materials' : 'details',
    )
    setLineModalOpen(true)
  }

  function closeLineModal() {
    setLineModalOpen(false)
    setEditingKey(null)
    setLineModalError('')
    setLineDrawerTab('details')
  }

  function patchDraft(patch: Partial<BuilderLine>) {
    setDraftLine((current) => ({ ...current, ...patch }))
  }

  function onDraftServiceChange(serviceId: string) {
    const service = services.find((item) => item._id === serviceId)
    if (!service) {
      patchDraft({ serviceId: '' })
      return
    }
    setDraftLine((current) => {
      const next = applyServiceToLine(current, service, settings?.overheadPercent ?? 10)
      return isLumpSumWork(workType) ? lumpLine(next) : next
    })
  }

  function saveLineModal() {
    const source = isLumpSumWork(workType) ? lumpLine(draftLine) : draftLine
    const priceError = quoteLinePriceError(workType, source)
    if (priceError) {
      setLineModalError(priceError)
      return
    }
    if (!source.name.trim()) {
      setLineModalError('Name is required.')
      setLineDrawerTab('details')
      return
    }

    const pricedDraft = withVendorFreight(source, vendors)
    const qtyFactor =
      source.kind === 'simple' ? source.quantity : Math.max(source.quantity, 1)
    // Material cost is recipe-based on the server; until preview returns, use last known unitCost.
    const lineCost = Number((source.unitCost * qtyFactor).toFixed(2))
    const marginMode =
      source.kind === 'material' ? source.marginMode ?? 'margin_percent' : 'sell'
    const targetMarkup =
      marginMode === 'margin_percent'
        ? source.marginPercentInput ?? source.targetMarkupPercent ?? 40
        : undefined
    // Never price markup lines from stale unitSell — that caused 30% → 39.97% on re-open.
    // Keep unitSell / sellTotalInput PRE-discount so the next save does not double-discount.
    const sellBeforeDiscount =
      marginMode === 'margin_percent' && targetMarkup !== undefined
        ? Number((lineCost * (1 + targetMarkup / 100)).toFixed(2))
        : Number((source.unitSell * qtyFactor).toFixed(2))
    const discount =
      source.discountType === 'percent'
        ? (sellBeforeDiscount * (source.discountValue || 0)) / 100
        : source.discountType === 'amount'
          ? source.discountValue || 0
          : 0
    const lineSell = Number(Math.max(0, sellBeforeDiscount - discount).toFixed(2))
    const preDiscountUnitSell =
      source.quantity > 0
        ? Number((sellBeforeDiscount / source.quantity).toFixed(2))
        : sellBeforeDiscount
    const nextLine: BuilderLine = {
      ...pricedDraft,
      materials: pricedDraft.materials ?? [],
      extras: (pricedDraft.extras ?? []).filter(
        (item) => item.source === 'freight' || item.label.trim(),
      ),
      marginMode,
      marginPercentInput: targetMarkup,
      targetMarkupPercent: targetMarkup,
      sellTotalInput: sellBeforeDiscount,
      sellBeforeDiscount,
      unitSell: preDiscountUnitSell,
      // Keep table totals in sync until preview returns.
      lineCost,
      lineSell,
      discountAmount: Number(discount.toFixed(2)),
      key: editingKey || source.key || newLineKey(),
    }
    if (nextLine.lineSell > 0 || nextLine.lineCost > 0) {
      nextLine.marginAmount = Number((nextLine.lineSell - nextLine.lineCost).toFixed(2))
      nextLine.marginPercent = profitOnCostPercent(nextLine.lineCost, nextLine.lineSell)
      nextLine.marginOnSellPercent = marginOnSellPercent(nextLine.lineCost, nextLine.lineSell)
    }

    if (editingKey) {
      setLines((current) =>
        current.map((line) => (line.key === editingKey ? nextLine : line)),
      )
    } else {
      setLines((current) => [...current, nextLine])
    }
    // Drop stale preview so table shows local totals until the next preview response.
    setPreview(null)
    closeLineModal()
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key))
    setPreview(null)
  }

  function mapSavedLines(saved: QuoteLine[]): BuilderLine[] {
    return saved.map((line) => toBuilderLine(line, workType))
  }

  function designLineMissing() {
    if (!designChoiceSet || designAvailable) return false
    return !lines.some((line) =>
      services.some((service) => service._id === line.serviceId && service.isDesign),
    )
  }

  function addExtraMaterial() {
    const material = catalogMaterials.find((item) => item._id === extraMaterialId)
    if (!material) {
      setLineModalError('Choose a material to add.')
      return
    }
    const qty = Number(extraMaterialQty || 1)
    if (!Number.isFinite(qty) || qty <= 0) {
      setLineModalError('Enter a quantity greater than 0.')
      return
    }
    setLineModalError('')
    setDraftLine((current) => {
      const existing = current.materials.findIndex(
        (item) => item.added && item.materialId === material._id,
      )
      const next = [...current.materials]
      if (existing >= 0) {
        const row = next[existing]!
        next[existing] = { ...row, qtyPerUnit: Number((row.qtyPerUnit + qty).toFixed(2)) }
      } else {
        next.push({
          materialId: material._id,
          materialName: material.name,
          qtyPerUnit: qty,
          materialUnit: material.defaultUnit,
          wastagePercent: 0,
          rate: material.manualCost,
          rateSource: 'manual',
          added: true,
        })
      }
      return withVendorFreight({ ...current, materials: next }, vendors)
    })
    setExtraMaterialId('')
    setExtraMaterialQty('1')
  }

  async function save(
    nextStatus?: 'draft' | 'pending_approval' | 'approved' | 'sent',
    options?: { navigate?: boolean },
  ): Promise<string | undefined> {
    if (status === 'accepted' || status === 'declined') {
      setError('Accepted or declined quotes cannot be edited.')
      return
    }
    if (!canCreate && !canUpdate) return
    if (!quoteDirty && !nextStatus) return
    const statusToSave =
      nextStatus ?? ((totals?.needsApproval ?? needsApproval) ? 'pending_approval' : 'draft')
    if (statusToSave !== 'draft' && designLineMissing()) {
      setError('Add a design service to this quote, or mark the design as already available.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const body = toQuotePayload({
        ...payloadBase,
        status: statusToSave,
      })
      if (isEdit && quoteId) {
        const saved = await quotesService.update(quoteId, body)
        setQuoteNumber(saved.quoteNumber)
        setStatus(saved.status)
        setNeedsApproval(saved.needsApproval)
        const nextLines = mapSavedLines(saved.lines)
        setLines(nextLines)
        syncQuoteBaseline({
          ...quoteForm,
          lines: nextLines,
          notes: saved.notes ?? notes,
          terms: saved.terms ?? terms,
          taxPercent: saved.taxPercent,
          title: saved.title,
        })
        return quoteId
      }
      const created = await quotesService.create(body)
      syncQuoteBaseline(quoteForm)
      if (options?.navigate !== false) {
        navigate(`/app/quotes/${created._id}`, { replace: true })
      }
      return created._id
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await save()
  }

  const isLocked = status === 'accepted' || status === 'declined'
  const fieldsDisabled = isLocked || (isEdit ? !canUpdate : !canCreate)
  const formReady = Boolean(clientId && locationId && title.trim() && lines.length > 0)
  const clientHasEmail = Boolean(clients.find((item) => item._id === clientId)?.email?.trim())
  const awaitingApproval = needsApproval && status === 'pending_approval'
  const canShowSend = canSend && !isLocked && !awaitingApproval
  const canShowConvert =
    Boolean(quoteId) &&
    canManageContracts &&
    (status === 'approved' || status === 'sent' || status === 'accepted')
  const busy = saving || sending

  async function openPreview() {
    setError('')
    setNotice('')
    if (quoteId && isLocked) {
      navigate(`/app/quotes/${quoteId}/preview`)
      return
    }
    if (!formReady) {
      setError('Add a client, location, title, and at least one service line before preview.')
      return
    }
    try {
      if (!quoteId) {
        const id = await save('draft', { navigate: false })
        if (!id) return
        navigate(`/app/quotes/${id}/preview`)
        return
      }
      const id = await save(status === 'sent' || status === 'approved' ? status : undefined)
      if (!id) return
      navigate(`/app/quotes/${id}/preview`)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function markSent() {
    if (isLocked) {
      setError('Accepted or declined quotes cannot be sent again.')
      return
    }
    if (awaitingApproval) {
      setError('Quote needs approval before sending.')
      return
    }
    if (!formReady) {
      setError('Add a client, location, title, and at least one service line before sending.')
      return
    }
    if (!clientHasEmail) {
      setError('Add an email on the client before sending this quote.')
      return
    }
    if (designLineMissing()) {
      setError('Add a design service to this quote, or mark the design as already available.')
      return
    }
    setSending(true)
    setError('')
    setNotice('')
    let id = quoteId
    try {
      const savedId = quoteId
        ? await save(status === 'sent' || status === 'approved' ? status : undefined)
        : await save('draft', { navigate: false })
      if (!savedId) return
      id = savedId
      const sent = await quotesService.send(id)
      const message =
        sent.email.delivery === 'smtp'
          ? `Quote emailed to ${sent.email.to}.`
          : `Quote marked sent. Email to ${sent.email.to} was written to the server log. Set SMTP_USER / SMTP_PASS (cPanel mailbox or Gmail app password) on the server to deliver for real.`
      if (!quoteId && id) {
        navigate(`/app/quotes/${id}`, { replace: true, state: { notice: message } })
        return
      }
      setStatus(sent.quote.status)
      setNotice(message)
    } catch (err) {
      const message = getErrorMessage(err)
      if (!quoteId && id) {
        navigate(`/app/quotes/${id}`, { replace: true, state: { error: message } })
        return
      }
      setError(message)
    } finally {
      setSending(false)
    }
  }

  async function convertToContract() {
    if (!quoteId) return
    if (linkedContractId) {
      navigate(`/app/contracts/${linkedContractId}`)
      return
    }
    setSaving(true)
    setError('')
    try {
      const created = await contractsService.createFromQuote({ quoteId, title, status: 'draft' })
      setLinkedContractId(created._id)
      navigate(`/app/contracts/${created._id}`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const previewByKey = useMemo(() => {
    const map = new Map<string, QuoteLine>()
    lines.forEach((line, index) => {
      const previewLine = preview?.lines?.[index]
      if (previewLine) map.set(line.key, previewLine)
    })
    return map
  }, [lines, preview])

  const lineColumns: Array<DataTableColumn<BuilderLine>> = [
    {
      id: 'index',
      header: '#',
      className: 'w-[3%]',
      cell: (line) => {
        const index = lines.findIndex((item) => item.key === line.key)
        return <span className="font-semibold text-muted">{index + 1}</span>
      },
    },
    {
      id: 'name',
      header: 'Service / line',
      className: 'w-[26%] min-w-0',
      cell: (line) => (
        <TableName
          className="w-full max-w-full"
          name={line.name || 'Untitled line'}
          description={line.description}
        />
      ),
    },
    {
      id: 'kind',
      header: 'Type',
      className: 'w-[14%]',
      cell: (line) => (
        <div className="flex min-w-0 flex-wrap gap-1">
          <Badge variant="muted">
            {lumpQuote && line.kind !== 'custom' ? 'Lump sum' : lineKindLabel(line.kind)}
          </Badge>
          {line.lowMargin || previewByKey.get(line.key)?.lowMargin ? (
            <Badge variant="warning">Low</Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: 'qty',
      header: 'Qty',
      className: 'w-[9%]',
      cell: (line) => (
        <span className="whitespace-nowrap">
          {line.quantity} {line.unit}
        </span>
      ),
    },
    {
      id: 'cost',
      header: 'Cost',
      className: 'w-[12%]',
      cell: (line) => (
        <span className="whitespace-nowrap tabular-nums">
          {money(previewByKey.get(line.key)?.lineCost ?? line.lineCost)}
        </span>
      ),
    },
    {
      id: 'sell',
      header: 'Sell',
      className: 'w-[12%]',
      cell: (line) => (
        <span className="whitespace-nowrap tabular-nums">
          {money(previewByKey.get(line.key)?.lineSell ?? line.lineSell)}
        </span>
      ),
    },
    {
      id: 'margin',
      header: 'Profit%',
      className: 'w-[12%]',
      cell: (line) => {
        const preview = previewByKey.get(line.key)
        const cost = preview?.lineCost ?? line.lineCost
        const sell = preview?.lineSell ?? line.lineSell
        const profit = preview?.marginPercent ?? profitOnCostPercent(cost, sell)
        const onSell =
          preview?.marginOnSellPercent ?? marginOnSellPercent(cost, sell)
        return (
          <span className="block tabular-nums">
            {(profit || 0).toFixed(1)}%
            <span className="mt-0.5 block text-[11px] font-normal text-muted">
              Margin {onSell.toFixed(1)}%
            </span>
          </span>
        )
      },
    },
    {
      id: 'actions',
      header: '',
      className: 'w-[14%]',
      cell: (line) => (
        <div
          className="flex items-center justify-end gap-2 pr-1"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <IconButton
            aria-label="Edit line"
            disabled={fieldsDisabled || busy}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              openEditLine(line)
            }}
          >
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            aria-label="Remove line"
            tone="danger"
            disabled={fieldsDisabled || busy}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              removeLine(line.key)
            }}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      ),
    },
  ]

  if (readyFor !== (quoteId ?? 'new')) {
    return (
      <RecordSkeleton
        layout="form"
        breadcrumbs={[crumb.crm, crumb.quotes, crumb.here(quoteId ? 'Quote' : 'New')]}
        icon={<FileText className="size-5" />}
        title="Quote Builder"
        description="Pick services, set margin, then email the quote."
      />
    )
  }

  const locationChoices =
    !locationId || locations.some((location) => location.id === locationId)
      ? locations
      : [...locations, { id: locationId, name: savedLocationName || 'Current location' }]

  const savedDefaultTax = settings?.taxPercent
  const taxIsValid = roundTaxPercent(taxPercent) !== null
  const taxMatchesDefault =
    savedDefaultTax !== undefined && sameTaxPercent(taxPercent, savedDefaultTax)
  let defaultTaxHint = 'Save the tax you want new quotes to start with.'
  if (!taxIsValid) {
    defaultTaxHint = 'Enter a tax from 0 to 100.'
  } else if (savingDefaultTax) {
    defaultTaxHint = 'Saving this tax for new quotes…'
  } else if (!canSetDefaultTax) {
    defaultTaxHint =
      savedDefaultTax === undefined
        ? 'Changing the company default needs company access.'
        : taxMatchesDefault
          ? 'New quotes open with this tax.'
          : `New quotes still open at ${formatTaxPercent(savedDefaultTax)}%. Changing that needs company access.`
  } else if (taxMatchesDefault) {
    defaultTaxHint = defaultTaxMessage || 'New quotes open with this tax. Quotes already saved keep their own rate.'
  } else if (savedDefaultTax !== undefined) {
    defaultTaxHint = `Turn this on to start new quotes at ${formatTaxPercent(taxPercent)}%. They currently start at ${formatTaxPercent(savedDefaultTax)}%.`
  }

  const totals = preview
  const modalTitle = editingKey
    ? 'Edit line item'
    : draftLine.kind === 'custom'
        ? 'Add custom service'
        : 'Add service'
  const showMaterialTabs = !lumpQuote && draftLine.kind === 'material'
  const materialCount = draftLine.materials.length
  const extrasCount =
    draftLine.extras.filter((item) => item.source !== 'freight').length +
    withVendorFreight(draftLine, vendors).extras.filter((item) => item.source === 'freight')
      .length
  const lineDrawerTabs = [
    { id: 'details', label: 'Details' },
    {
      id: 'materials',
      label: materialCount ? `Materials (${materialCount})` : 'Materials',
    },
    { id: 'extras', label: extrasCount ? `Costs (${extrasCount})` : 'Costs' },
  ]

  return (
    <>
        <form className="w-full min-w-0 cultivate-reveal" onSubmit={onSubmit}>
        <Stack className="gap-5">
          <div>
            <PageHeader
              breadcrumbs={[crumb.crm, crumb.quotes, crumb.here(quoteNumber || 'New')]}
              icon={<FileText className="size-5" />}
              title="Quote Builder"
              description="Pick services, set margin, then email the quote."
              onRefresh={() => setReloadKey((value) => value + 1)}
              refreshing={loading}
              actions={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || (!quoteId && !formReady)}
                    onClick={() => void openPreview()}
                  >
                    <Eye className="size-4" />
                    Preview
                  </Button>
                  {canShowSend ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={
                        busy || !formReady || !clientHasEmail || designLineMissing()
                      }
                      onClick={() => void markSent()}
                    >
                      <Send className="size-4" />
                      {sending ? 'Sending…' : status === 'sent' ? 'Resend quote' : 'Send quote'}
                    </Button>
                  ) : null}
                  {canShowConvert ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void convertToContract()}
                    >
                      <FileSignature className="size-4" />
                      {linkedContractId ? 'View contract' : 'Convert to contract'}
                    </Button>
                  ) : null}
                  {!isLocked ? (
                    <Button
                      type="submit"
                      disabled={busy || fieldsDisabled || !quoteDirty}
                      variant={status === 'pending_approval' ? 'secondary' : 'primary'}
                    >
                      <Save className="size-4" />
                      {saving
                        ? 'Saving…'
                        : status === 'pending_approval'
                          ? 'Sent for approval'
                          : needsApproval || totals?.needsApproval
                            ? 'Save for approval'
                            : 'Save draft'}
                    </Button>
                  ) : null}
                </>
              }
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {quoteNumber ? (
                <Badge variant="forest" icon={<FileText className="size-3" />}>
                  {quoteNumber}
                </Badge>
              ) : null}
              <Badge
                variant={status === 'pending_approval' ? 'warning' : 'muted'}
                icon={<Tag className="size-3" />}
              >
                {status}
              </Badge>
              {(needsApproval || totals?.needsApproval) &&
              (status === 'draft' || status === 'pending_approval') ? (
                <Badge variant="warning" icon={<AlertTriangle className="size-3" />}>
                  Needs approval (low margin or discount limit)
                </Badge>
              ) : null}
            </div>
          </div>

          {isLocked ? (
            <Alert variant="info">
              This quote is {status}. It is read-only. Use Preview to open the client document
              {linkedContractId
                ? ', or View contract to open the linked contract.'
                : canShowConvert
                  ? ', or Convert to contract if one has not been created yet.'
                  : '.'}
            </Alert>
          ) : null}
          {notice ? <Alert variant="success">{notice}</Alert> : null}
          {error ? <Alert variant="error">{error}</Alert> : null}

          <Panel>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
              <Field label="Client" htmlFor="quote-client" requiredMark>
                <Select
                  leadingIcon={<User className="size-4" />}
                  id="quote-client"
                  required
                  disabled={fieldsDisabled}
                  value={clientId}
                  onChange={(event) => {
                    const next = event.target.value
                    setClientId(next)
                    const selected = clients.find((item) => item._id === next)
                    if (selected) {
                      const loc =
                        typeof selected.locationId === 'string'
                          ? selected.locationId
                          : selected.locationId._id
                      setLocationId(loc)
                      setSavedLocationName(
                        typeof selected.locationId === 'string' ? '' : selected.locationId.name,
                      )
                      if (!title) setTitle(`${selected.name} — Quote`)
                    }
                  }}
                >
                  <option value="" disabled>
                    Select client
                  </option>
                  {clients.map((client) => (
                    <option key={client._id} value={client._id}>
                      {client.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Assigned Branch" htmlFor="quote-location" requiredMark>
                <Select
                  leadingIcon={<MapPin className="size-4" />}
                  id="quote-location"
                  required
                  disabled={fieldsDisabled}
                  value={locationId}
                  onChange={(event) => setLocationId(event.target.value)}
                >
                  {locationChoices.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Work type" htmlFor="quote-work-type">
                <Select
                  leadingIcon={<HardHat className="size-4" />}
                  id="quote-work-type"
                  disabled={fieldsDisabled}
                  value={workType}
                  onChange={(event) => chooseWorkType(event.target.value as WorkTypeId)}
                >
                  {WORK_CATALOG.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {subtypeOptions.length > 0 ? (
                <Field label="Project types" htmlFor="quote-project-types">
                  <MultiSelect
                    id="quote-project-types"
                    value={projectTypes}
                    minSelected={1}
                    disabled={fieldsDisabled}
                    placeholder="Select project types"
                    options={subtypeOptions.map((option) => ({
                      value: option.id,
                      label: option.label,
                    }))}
                    onChange={(next) => changeProjectTypes(next as ProjectSubtypeId[])}
                  />
                </Field>
              ) : null}
              <Field label="Quote date" htmlFor="quote-date">
                <Input
                  leadingIcon={<Calendar className="size-4" />}
                  id="quote-date"
                  type="date"
                  disabled={fieldsDisabled}
                  value={quoteDate}
                  onChange={(event) => setQuoteDate(event.target.value)}
                />
              </Field>
              <Field label="Valid until" htmlFor="quote-valid">
                <Input
                  leadingIcon={<Calendar className="size-4" />}
                  id="quote-valid"
                  type="date"
                  disabled={fieldsDisabled}
                  value={validUntil}
                  onChange={(event) => setValidUntil(event.target.value)}
                />
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Project / quote name" htmlFor="quote-title" requiredMark>
                <Input
                  leadingIcon={<FileText className="size-4" />}
                  id="quote-title"
                  required
                  disabled={fieldsDisabled}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Smith Residence — Backyard Renovation"
                />
              </Field>
            </div>
          </Panel>

          <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-3">
              <div className="cultivate-bar">
                <strong className="text-sm font-bold">Service lines</strong>
                {!fieldsDisabled ? (
                  <div className="cultivate-actions">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => openAddLine('simple')}
                    >
                      <Plus className="size-4" />
                      Add service
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => openAddLine('custom')}
                      icon={<Plus className="size-4" />}
                    >
                      Custom service
                    </Button>
                  </div>
                ) : null}
              </div>

              <DataTable
                fit
                columns={lineColumns}
                data={lines}
                getRowId={(line) => line.key}
                emptyIcon={<FileText className="size-5" />}
                emptyMessage="No services yet. Add a service or a custom service."
              />
            </div>

            <Panel className="h-fit min-w-0 space-y-3 xl:sticky xl:top-6">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <Calculator className="size-4 text-forest-700 dark:text-forest-300" />
                Quote summary
              </h3>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="font-semibold">{money(totals?.subtotal ?? 0)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Discount</dt>
                  <dd className="font-semibold">{money(totals?.totalDiscount ?? 0)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Estimated cost</dt>
                  <dd className="font-semibold">{money(totals?.totalCost ?? 0)}</dd>
                </div>
                <div className="rounded-2xl border border-forest-300/35 bg-forest-100/60 px-3 py-2 backdrop-blur-md dark:border-forest-400/25 dark:bg-forest-500/10">
                  <div className="flex justify-between gap-3">
                    <dt className="text-forest-700 dark:text-forest-300">Estimated profit%</dt>
                    <dd className="font-bold text-forest-800 dark:text-forest-200">
                      {(totals?.averageMarginPercent ?? 0).toFixed(1)}%
                    </dd>
                  </div>
                  <p className="mt-1 text-[11px] text-forest-700/80 dark:text-forest-300/80">
                    On cost (profit). Margin on sell{' '}
                    {(totals?.totalCost ?? 0) > 0 && (totals?.subtotal ?? 0) - (totals?.totalDiscount ?? 0) > 0
                      ? marginOnSellPercent(
                          totals?.totalCost ?? 0,
                          (totals?.subtotal ?? 0) - (totals?.totalDiscount ?? 0),
                        ).toFixed(1)
                      : '0.0'}
                    %.
                  </p>
                </div>
                <div className="space-y-2">
                  <Field label="Tax %" htmlFor="tax-percent">
                    <Input
                      leadingIcon={<Percent className="size-4" />}
                      id="tax-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      disabled={fieldsDisabled}
                      value={taxPercent}
                      onChange={(event) => changeTaxPercent(event.target.value)}
                    />
                  </Field>
                  <div className="flex items-center gap-1.5">
                    <Toggle
                      size="sm"
                      checked={taxMatchesDefault}
                      disabled={
                        fieldsDisabled ||
                        !canSetDefaultTax ||
                        savingDefaultTax ||
                        !taxIsValid ||
                        taxMatchesDefault
                      }
                      className={taxMatchesDefault && canSetDefaultTax ? 'cursor-default opacity-100' : undefined}
                      label={
                        savingDefaultTax
                          ? 'Saving default…'
                          : taxMatchesDefault
                            ? 'Default for new quotes'
                            : 'Save as default for new quotes'
                      }
                      onChange={(checked) => {
                        if (checked) void saveDefaultTax()
                      }}
                    />
                    <Tooltip content={defaultTaxHint} label="About default tax" />
                  </div>
                  {defaultTaxError ? (
                    <p className="text-xs font-medium text-danger" role="alert">
                      {defaultTaxError}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Toggle
                      size="sm"
                      checked={designAvailable}
                      disabled={fieldsDisabled}
                      label="Design already available"
                      onChange={(checked) => {
                        setDesignAvailable(checked)
                        setDesignChoiceSet(true)
                      }}
                    />
                    <Tooltip
                      content="Turn this on when the client already has a design. The design file is uploaded on the contract, and the project cannot start without it. Leave it off to price design as a service. That service is first on the project."
                      label="About design on this quote"
                    />
                  </div>
                  <p className="text-xs text-muted">
                    {!designChoiceSet
                      ? 'Choose whether this client already has a design.'
                      : designAvailable
                        ? 'The design file is required on the contract before the project starts.'
                        : designLineMissing()
                          ? 'Add a design service before sending this quote.'
                          : 'Design is the first service on the project.'}
                  </p>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Tax</dt>
                  <dd className="font-semibold">{money(totals?.taxAmount ?? 0)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-2 text-base dark:border-white/10">
                  <dt className="font-bold">Total</dt>
                  <dd className="font-extrabold">{money(totals?.grandTotal ?? 0)}</dd>
                </div>
              </dl>
              <Button
                type="button"
                className="w-full"
                disabled={busy || (!quoteId && !formReady)}
                onClick={() => void openPreview()}
              >
                <Eye className="size-4" />
                Preview client quote
              </Button>
              <p className="text-xs break-words text-muted">
                Preview shows the same client view the PDF and email use — never materials, vendors, cost or margin.
              </p>
            </Panel>
          </div>

          <div className="grid w-full min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Notes" htmlFor="quote-notes">
              <Textarea
                leadingIcon={<FileText className="size-4" />}
                id="quote-notes"
                disabled={fieldsDisabled}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
            <Field label="Terms & conditions" htmlFor="quote-terms">
              <Textarea
                leadingIcon={<FileText className="size-4" />}
                id="quote-terms"
                disabled={fieldsDisabled}
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
              />
            </Field>
          </div>
        </Stack>
      </form>

      <Drawer
        open={lineModalOpen}
        onClose={closeLineModal}
        icon={<FileText className="size-5" />}
        title={modalTitle}
        description={
          showMaterialTabs
            ? 'Recipe and added items on Materials. Fees on Costs.'
            : 'Fill in pricing details, then add the line to the quote table.'
        }
        width="xl"
        footer={
          <>
            <Button type="button" variant="ghost" onClick={closeLineModal}>
              Cancel
            </Button>
            <Button type="button" onClick={saveLineModal} icon={<Check className="size-4" />}>
              {editingKey ? 'Save changes' : 'Add to quote'}
            </Button>
          </>
        }
      >
        <Stack className="gap-3">
          {lineModalError ? <Alert variant="error">{lineModalError}</Alert> : null}

          <Badge variant="forest" className="w-fit">
            {lineKindLabel(draftLine.kind)}
          </Badge>

          {showMaterialTabs ? (
            <SegmentedControl
              className="w-full"
              items={lineDrawerTabs}
              value={lineDrawerTab}
              onChange={(id) => setLineDrawerTab(id as 'details' | 'materials' | 'extras')}
            />
          ) : null}

          {!showMaterialTabs || lineDrawerTab === 'details' ? (
            <Stack className="gap-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(draftLine.kind === 'simple' || draftLine.kind === 'material') && (
                  <Field label="Service" htmlFor="draft-service">
                    <SearchableSelect
                      leadingIcon={<Layers3 className="size-4" />}
                      id="draft-service"
                      value={draftLine.serviceId ?? ''}
                      onChange={onDraftServiceChange}
                      placeholder="Select service"
                      searchPlaceholder="Search services"
                      emptyLabel="Select service"
                      options={services
                        .filter((service) => serviceFitsWork(service, workType, projectTypes))
                        .map((service) => ({
                          value: service._id,
                          label: service.isDesign ? `${service.name} · Design` : service.name,
                        }))}
                    />
                  </Field>
                )}
                <Field label="Name" htmlFor="draft-name" requiredMark>
                  <Input
                    leadingIcon={<FileText className="size-4" />}
                    id="draft-name"
                    required
                    value={draftLine.name}
                    onChange={(event) => patchDraft({ name: event.target.value })}
                  />
                </Field>
                {lumpQuote ? (
                  <p className="text-sm text-muted sm:col-span-2">
                    One cost and one sell price. The quantity stays at 1.
                  </p>
                ) : (
                  <>
                    <Field label="Quantity" htmlFor="draft-qty">
                      <Input
                        leadingIcon={<Hash className="size-4" />}
                        id="draft-qty"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draftLine.quantity}
                        onChange={(event) => {
                          const quantity = Number(event.target.value || 0)
                          patchDraft({
                            quantity,
                            ...(draftLine.marginMode === 'sell' || draftLine.kind !== 'material'
                              ? {
                                  marginMode: 'sell' as const,
                                  sellTotalInput: Number((draftLine.unitSell * quantity).toFixed(2)),
                                }
                              : {}),
                          })
                        }}
                      />
                    </Field>
                    <Field label="Unit" htmlFor="draft-unit">
                      <Input
                        leadingIcon={<Ruler className="size-4" />}
                        id="draft-unit"
                        value={draftLine.unit}
                        onChange={(event) => patchDraft({ unit: event.target.value })}
                      />
                    </Field>
                  </>
                )}
              </div>

              <Field label="Scope / description" htmlFor="draft-scope">
                <Input
                  leadingIcon={<FileText className="size-4" />}
                  id="draft-scope"
                  value={draftLine.description ?? ''}
                  onChange={(event) => patchDraft({ description: event.target.value })}
                  placeholder="What the client sees on the PDF"
                />
              </Field>

              {draftLine.kind === 'simple' || draftLine.kind === 'custom' ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Field label={lumpQuote ? 'Lump cost' : 'Unit cost'} htmlFor="draft-cost">
                    <Input
                      leadingIcon={<DollarSign className="size-4" />}
                      id="draft-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={draftLine.unitCost}
                      onChange={(event) =>
                        patchDraft({ unitCost: Number(event.target.value || 0) })
                      }
                    />
                  </Field>
                  <Field label={lumpQuote ? 'Lump sell' : 'Unit sell'} htmlFor="draft-sell">
                    <Input
                      leadingIcon={<DollarSign className="size-4" />}
                      id="draft-sell"
                      type="number"
                      min="0"
                      step="0.01"
                      value={draftLine.unitSell}
                      onChange={(event) => {
                        const unitSell = Number(event.target.value || 0)
                        patchDraft({
                          unitSell,
                          marginMode: 'sell',
                          sellTotalInput: Number((unitSell * draftLine.quantity).toFixed(2)),
                        })
                      }}
                    />
                  </Field>
                  <Field label="Discount %" htmlFor="draft-disc">
                    <Input
                      leadingIcon={<Percent className="size-4" />}
                      id="draft-disc"
                      type="number"
                      min="0"
                      step="0.1"
                      value={draftLine.discountType === 'percent' ? draftLine.discountValue : 0}
                      onChange={(event) =>
                        patchDraft({
                          discountType: 'percent',
                          discountValue: Number(event.target.value || 0),
                        })
                      }
                    />
                  </Field>
                </div>
              ) : null}

              {showMaterialTabs ? (
                <div className="space-y-2">
                  <strong className="text-sm text-ink">Cost &amp; margin</strong>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label="Labour cost" htmlFor="draft-labour">
                      <Input
                        leadingIcon={<DollarSign className="size-4" />}
                        id="draft-labour"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draftLine.labourCost}
                        onChange={(event) =>
                          patchDraft({ labourCost: Number(event.target.value || 0) })
                        }
                      />
                    </Field>
                    <Field label="Overhead %" htmlFor="draft-oh">
                      <Input
                        leadingIcon={<Percent className="size-4" />}
                        id="draft-oh"
                        type="number"
                        min="0"
                        step="0.1"
                        value={draftLine.overheadPercent}
                        onChange={(event) =>
                          patchDraft({ overheadPercent: Number(event.target.value || 0) })
                        }
                      />
                    </Field>
                    <Field label="Target profit %" htmlFor="draft-margin">
                      <Input
                        leadingIcon={<Percent className="size-4" />}
                        id="draft-margin"
                        type="number"
                        min="0"
                        step="0.1"
                        value={draftLine.marginPercentInput ?? 40}
                        onChange={(event) =>
                          patchDraft({
                            marginMode: 'margin_percent',
                            marginPercentInput: Number(event.target.value || 0),
                          })
                        }
                      />
                    </Field>
                    <Field label="Discount %" htmlFor="draft-disc-material">
                      <Input
                        leadingIcon={<Percent className="size-4" />}
                        id="draft-disc-material"
                        type="number"
                        min="0"
                        step="0.1"
                        value={draftLine.discountType === 'percent' ? draftLine.discountValue : 0}
                        onChange={(event) =>
                          patchDraft({
                            discountType: 'percent',
                            discountValue: Number(event.target.value || 0),
                          })
                        }
                      />
                    </Field>
                  </div>
                </div>
              ) : null}
            </Stack>
          ) : null}

          {showMaterialTabs && lineDrawerTab === 'materials' ? (
            <div className="space-y-3">
              {draftLine.materials.length === 0 ? (
                <p className="text-sm text-muted">
                  Pick a service on Details to load the recipe materials.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-line">
                  <div className="max-h-[min(22rem,calc(100vh-22rem))] overflow-auto">
                    <table className="w-full min-w-[34rem] border-collapse text-sm [&_input]:!h-8 [&_input]:rounded-lg [&_select]:!h-8 [&_select]:rounded-lg">
                      <thead className="sticky top-0 z-[1]">
                        <tr className="cultivate-table-head text-left text-white">
                          <th className="px-3 py-2 font-semibold whitespace-nowrap">Material</th>
                          <th className="w-24 px-2 py-2 font-semibold whitespace-nowrap">Qty</th>
                          <th className="min-w-[9rem] px-2 py-2 font-semibold whitespace-nowrap">
                            Rate
                          </th>
                          <th className="w-28 px-2 py-2 font-semibold whitespace-nowrap">Cost</th>
                          <th className="w-10 px-1 py-2" aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {draftLine.materials.map((material, materialIndex) => {
                          const offers = vendorOffers(vendors, material)
                          const staleDays = settings?.rateStaleDays ?? 30
                          const stale =
                            material.rateSource === 'vendor' &&
                            isRateStale(material.rateUpdatedAt, staleDays)
                          return (
                            <tr
                              key={`${material.materialName}-${materialIndex}`}
                              className="border-b border-line last:border-b-0"
                            >
                              <td className="px-3 py-1.5 align-middle">
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <strong className="truncate text-ink">
                                    {material.materialName}
                                  </strong>
                                  <span className="inline-flex flex-wrap items-center gap-1">
                                    <Badge variant={material.added ? 'gold' : 'muted'}>
                                      {material.added ? 'Custom added' : 'Recipe'}
                                    </Badge>
                                    <span className="text-xs text-muted">
                                      {material.materialUnit}
                                      {material.wastagePercent
                                        ? ` · wastage ${material.wastagePercent}%`
                                        : ''}
                                    </span>
                                  </span>
                                </div>
                              </td>
                              <td className="px-2 py-1.5 align-middle">
                                {material.added ? (
                                  <Input
                                    id={`added-qty-${materialIndex}`}
                                    aria-label={`Quantity for ${material.materialName}`}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={material.qtyPerUnit}
                                    onChange={(event) => {
                                      const next = [...draftLine.materials]
                                      next[materialIndex] = {
                                        ...material,
                                        qtyPerUnit: Number(event.target.value || 0),
                                      }
                                      patchDraft({ materials: next })
                                    }}
                                  />
                                ) : (
                                  <span className="font-semibold tabular-nums text-ink">
                                    {material.qtyPerUnit}
                                  </span>
                                )}
                              </td>
                              <td className="px-2 py-1.5 align-middle">
                                <Select
                                  id={`material-rate-source-${materialIndex}`}
                                  aria-label={`Rate source for ${material.materialName}`}
                                  value={
                                    material.rateSource === 'vendor'
                                      ? material.vendorId ?? 'manual'
                                      : 'manual'
                                  }
                                  onChange={(event) => {
                                    const next = [...draftLine.materials]
                                    if (event.target.value === 'manual') {
                                      next[materialIndex] = {
                                        ...material,
                                        rateSource: 'manual',
                                        vendorId: undefined,
                                        vendorName: undefined,
                                        rateUpdatedAt: undefined,
                                        stock: undefined,
                                      }
                                    } else {
                                      const offer = offers.find(
                                        (item) => item.vendor._id === event.target.value,
                                      )
                                      if (!offer) return
                                      next[materialIndex] = {
                                        ...material,
                                        rateSource: 'vendor',
                                        vendorId: offer.vendor._id,
                                        vendorName: offer.vendor.name,
                                        rate: offer.rate.rate,
                                        rateUpdatedAt: offer.rate.rateUpdatedAt,
                                        stock: offer.rate.stock,
                                      }
                                    }
                                    setDraftLine((current) =>
                                      withVendorFreight({ ...current, materials: next }, vendors),
                                    )
                                  }}
                                >
                                  <option value="manual">Manual cost</option>
                                  {offers.map((offer) => (
                                    <option key={offer.vendor._id} value={offer.vendor._id}>
                                      {offer.vendor.name} · {money(offer.rate.rate)}
                                      {isRateStale(offer.rate.rateUpdatedAt, staleDays)
                                        ? ' · old'
                                        : ''}
                                    </option>
                                  ))}
                                </Select>
                              </td>
                              <td className="px-2 py-1.5 align-middle">
                                {material.rateSource === 'vendor' ? (
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-semibold tabular-nums text-ink">
                                      {money(material.rate)}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-xs text-muted">
                                        {material.stock != null
                                          ? `Stock ${material.stock}`
                                          : 'Vendor'}
                                      </span>
                                      {stale ? <Badge variant="orange">Old rate</Badge> : null}
                                    </div>
                                  </div>
                                ) : (
                                  <Input
                                    id={`material-rate-${materialIndex}`}
                                    aria-label={`Manual cost for ${material.materialName}`}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={material.rate}
                                    onChange={(event) => {
                                      const next = [...draftLine.materials]
                                      next[materialIndex] = {
                                        ...material,
                                        rate: Number(event.target.value || 0),
                                        rateSource: 'manual',
                                      }
                                      patchDraft({ materials: next })
                                    }}
                                  />
                                )}
                              </td>
                              <td className="px-1 py-1.5 align-middle">
                                {material.added ? (
                                  <IconButton
                                    aria-label={`Remove ${material.materialName}`}
                                    tone="danger"
                                    onClick={() => {
                                      const next = draftLine.materials.filter(
                                        (_, index) => index !== materialIndex,
                                      )
                                      setDraftLine((current) =>
                                        withVendorFreight(
                                          { ...current, materials: next },
                                          vendors,
                                        ),
                                      )
                                    }}
                                  >
                                    <Trash2 className="size-3.5" />
                                  </IconButton>
                                ) : null}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <div className="space-y-2 rounded-xl border border-line p-3">
                <div className="flex items-center gap-1.5">
                  <strong className="text-sm">Add material</strong>
                  <Tooltip
                    content="Job-specific materials (plants, extras) stay on this quote only — not on the service recipe. Their qty is a job total and does not multiply by the line SF/quantity."
                    label="About added materials"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_6.5rem_auto] sm:items-end">
                  <Field label="Material" htmlFor="extra-material">
                    <SearchableSelect
                      leadingIcon={<Package className="size-4" />}
                      id="extra-material"
                      value={extraMaterialId}
                      onChange={setExtraMaterialId}
                      placeholder="Select material"
                      searchPlaceholder="Search materials"
                      emptyLabel="Select material"
                      options={catalogMaterials
                        .filter((item) => item.isActive)
                        .map((item) => ({ value: item._id, label: item.name }))}
                    />
                  </Field>
                  <Field
                    label="Qty (job total)"
                    htmlFor="extra-material-qty"
                    hint="Not per SF — stays fixed when the line quantity changes."
                  >
                    <Input
                      id="extra-material-qty"
                      type="number"
                      min="0"
                      step="0.01"
                      value={extraMaterialQty}
                      onChange={(event) => setExtraMaterialQty(event.target.value)}
                    />
                  </Field>
                  <Button type="button" variant="outline" size="sm" onClick={addExtraMaterial}>
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {showMaterialTabs && lineDrawerTab === 'extras' ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="cultivate-bar">
                  <strong>Extra costs</strong>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      patchDraft({
                        extras: [
                          ...draftLine.extras.filter((item) => item.source !== 'freight'),
                          { label: '', amount: 0, source: 'manual' },
                        ],
                      })
                    }
                  >
                    Add extra
                  </Button>
                </div>
                {withVendorFreight(draftLine, vendors)
                  .extras.filter((item) => item.source === 'freight')
                  .map((extra) => (
                    <div
                      key={`freight-${extra.vendorId}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span>{extra.label}</span>
                      <span>{money(extra.amount)}</span>
                    </div>
                  ))}
                {draftLine.extras.filter((item) => item.source !== 'freight').length === 0 &&
                withVendorFreight(draftLine, vendors).extras.every(
                  (item) => item.source !== 'freight',
                ) ? (
                  <p className="text-sm text-muted">
                    Equipment, disposal, permits. Vendor delivery is added here automatically.
                  </p>
                ) : null}
                {draftLine.extras
                  .filter((item) => item.source !== 'freight')
                  .map((extra, extraIndex) => (
                    <div
                      key={`extra-${extraIndex}`}
                      className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]"
                    >
                      <Input
                        leadingIcon={<FileText className="size-4" />}
                        aria-label="Extra cost label"
                        value={extra.label}
                        onChange={(event) => {
                          const manual = draftLine.extras.filter(
                            (item) => item.source !== 'freight',
                          )
                          manual[extraIndex] = { ...extra, label: event.target.value }
                          patchDraft({ extras: manual })
                        }}
                      />
                      <Input
                        leadingIcon={<DollarSign className="size-4" />}
                        aria-label="Extra cost amount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={extra.amount}
                        onChange={(event) => {
                          const manual = draftLine.extras.filter(
                            (item) => item.source !== 'freight',
                          )
                          manual[extraIndex] = {
                            ...extra,
                            amount: Number(event.target.value || 0),
                          }
                          patchDraft({ extras: manual })
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patchDraft({
                            extras: draftLine.extras
                              .filter((item) => item.source !== 'freight')
                              .filter((_, index) => index !== extraIndex),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}
        </Stack>
      </Drawer>
    </>
  )
}
