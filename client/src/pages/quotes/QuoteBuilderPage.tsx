import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  AlertTriangle,
  Calendar,
  Check,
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
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DecimalInput,
  DisabledHint,
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  MultiSelect,
  PageHeader,
  Panel,
  RecordSkeleton,
  SearchableSelect,
  SegmentedControl,
  Select,
  SectionCard,
  Spinner,
  Stack,
  TableName,
  Textarea,
  Toggle,
  Tooltip,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { IncludedScopeList } from '../../components/quotes/IncludedScopeList'
import { LinePriceBar } from '../../components/quotes/LinePriceBar'
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { newId } from '../../lib/id'
import {
  extendRate,
  lineQtyFactor,
  outdoorEditorAmounts,
  quoteLineAmounts,
  roundMoney,
  summarizeQuoteLines,
} from '../../lib/linePrice'
import {
  DESIGN_SEND_REASON,
  QUOTE_NOT_READY_REASON,
  quoteContractReasons,
  quoteSendReasons,
  uniqueReasons,
} from '../../lib/quoteSend'
import {
  WORK_CATALOG,
  allowedLineKinds,
  isLumpSumWork,
  isLumpUnit,
  quoteLinePriceError,
  quoteLineUnitChoices,
  quoteLineUnitError,
  serviceFitsWork,
  workTypeDefinition,
  type ProjectSubtypeId,
  type WorkTypeId,
} from '../../lib/workCatalog'
import { materialPickerOption } from '../../lib/catalogLabels'
import { partnerTradeLabel, partnerTradesLabel } from '../../lib/partnerTrades'
import { decimalFieldText } from '../../lib/decimalField'
import { alignLineVendorRates, isRateStale, offersForBranch, withVendorFreight } from '../../lib/vendorRates'
import { collectPages } from '../../services/pagination'
import {
  catalogService,
  clientsService,
  contractsService,
  organizationService,
  quotesService,
} from '../../services'
import { useAuthStore } from '../../store/authStore'
import { clientLocationIds, clientLocationRefs, type ClientRecord } from '../../types/client'
import {
  type MaterialRecord,
  type PartnerRecord,
  type ServiceRecord,
  type VendorRecord,
} from '../../types/catalog'
import {
  emptyQuoteLine,
  marginOnSellPercent,
  money,
  profitOnCostPercent,
  quoteStatusLabel,
  quoteStatusVariant,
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

interface ScopeProposalRow {
  serviceId: string
  name: string
  unit: string
  pricingMode: 'simple' | 'material'
  quantityText: string
}

function partnerRateLabel(rate: number, unit: string | undefined) {
  if (isLumpUnit(unit)) return `${money(rate)} lump`
  return unit ? `${money(rate)} / ${unit}` : money(rate)
}

function rateFormula(rate: number, quantity: number) {
  const shown = roundMoney(rate)
  return `${money(shown)} × ${quantity} = ${money(extendRate(shown, quantity))}`
}

function partnerPriceHint(
  line: Pick<BuilderLine, 'partnerId' | 'partnerName' | 'partnerRate' | 'unit' | 'partnerUnit'>,
) {
  if (!line.partnerId) return undefined
  const who = line.partnerName || 'partner'
  if (line.partnerRate == null) return `From ${who}`
  const unit = line.unit || line.partnerUnit
  if (isLumpUnit(unit)) return `From ${who} · ${money(line.partnerRate)} lump`
  return unit ? `From ${who} · ${money(line.partnerRate)} / ${unit}` : `From ${who} · ${money(line.partnerRate)}`
}

/** A saved partner rate is copied only when this line still uses that rate's unit. A custom line has none. */
function quotePartnerRate(
  lineUnit: string | undefined,
  serviceUnit: string | undefined,
  savedRate: number | undefined,
) {
  if (savedRate == null || !serviceUnit) return 0
  if (isLumpUnit(lineUnit) !== isLumpUnit(serviceUnit)) return 0
  return savedRate
}

/** An LS or JOB line is one job. A saved quantity above 1 is folded back to the per-unit sell. */
function lockLumpLine(line: BuilderLine): BuilderLine {
  if (!isLumpUnit(line.unit) || line.quantity === 1) return line
  if (line.marginMode !== 'sell') return { ...line, quantity: 1 }
  const perUnit =
    line.quantity > 0
      ? Number(((line.sellTotalInput ?? line.unitSell) / line.quantity).toFixed(2))
      : line.unitSell
  return {
    ...line,
    quantity: 1,
    unitSell: perUnit,
    sellTotalInput: perUnit,
    sellBeforeDiscount: perUnit,
  }
}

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

function parseTaxDraft(value: string) {
  if (value.trim() === '') return null
  return roundTaxPercent(Number(value))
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

function clientBranch(client: ClientRecord) {
  const ref = clientLocationRefs(client)[0]
  if (!ref) return { id: '', name: '' }
  if (typeof ref === 'string') return { id: ref, name: '' }
  return { id: ref._id, name: ref.name }
}

/** Keep a typed quantity as text so a leading 0 does not stick in front of the number. */
function quantityFieldText(raw: string) {
  return decimalFieldText(raw)
}

function quantityFromText(text: string) {
  if (!text || text === '.' || text === '0.') return 0
  const quantity = Number(text)
  return Number.isFinite(quantity) ? quantity : 0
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
    line.marginMode ??
    (typeof line.targetMarkupPercent === 'number' || line.kind === 'material'
      ? 'margin_percent'
      : 'sell')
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
    marginPercentInput: marginMode === 'margin_percent' ? targetMarkupFromLine(line) : undefined,
    sellTotalInput: marginMode === 'sell' ? sellBefore : undefined,
    targetMarkupPercent: marginMode === 'margin_percent' ? targetMarkupFromLine(line) : undefined,
    unitSell:
      marginMode === 'sell'
        ? line.quantity > 0
          ? Number((sellBefore / line.quantity).toFixed(2))
          : sellBefore
        : line.unitSell,
    sellBeforeDiscount: sellBefore,
  }
  return isLumpSumWork(workType) ? lumpLine(mapped) : lockLumpLine(mapped)
}

function lumpLine(line: BuilderLine): BuilderLine {
  const amounts = quoteLineAmounts(line)
  const sellTotal = amounts.sellBefore
  const rolledCost = roundMoney(amounts.directCost + amounts.overheadAmount)
  return {
    ...line,
    kind: line.kind === 'custom' ? 'custom' : 'simple',
    unit: 'LS',
    quantity: 1,
    materials: [],
    overheadPercent: 0,
    unitCost: line.partnerId ? line.unitCost : rolledCost,
    labourCost: amounts.labourTotal,
    partnerRate: line.partnerId ? amounts.directCost : line.partnerRate,
    marginMode: 'sell',
    marginPercentInput: undefined,
    targetMarkupPercent: undefined,
    unitSell: sellTotal,
    sellTotalInput: sellTotal,
    sellBeforeDiscount: sellTotal,
    lineCost: amounts.lineCost,
    lineSell: amounts.lineSell,
  }
}

function applyServiceToLine(
  line: BuilderLine,
  service: ServiceRecord,
  overheadPercent: number,
): BuilderLine {
  const kind: QuoteLineKind = service.pricingMode === 'material' ? 'material' : 'simple'
  const quantity = isLumpUnit(service.unit) ? 1 : line.quantity

  return {
    ...line,
    kind,
    serviceId: service._id,
    name: service.name,
    description: service.description ?? '',
    unit: service.unit,
    quantity,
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
    partnerId: undefined,
    partnerName: undefined,
    partnerRate: undefined,
    partnerUnit: undefined,
    marginMode: kind === 'material' ? 'margin_percent' : 'sell',
    marginPercentInput: kind === 'material' ? 40 : undefined,
    sellTotalInput:
      kind === 'material'
        ? undefined
        : Number(((service.sellPrice ?? 0) * (quantity || 1)).toFixed(2)),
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
  const [partners, setPartners] = useState<PartnerRecord[]>([])
  const [settings, setSettings] = useState<QuoteSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const [proceeding, setProceeding] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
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
  const [taxEditing, setTaxEditing] = useState(false)
  const [taxDraft, setTaxDraft] = useState('8')
  const [designAvailable, setDesignAvailable] = useState(false)
  const [designChoiceSet, setDesignChoiceSet] = useState(!quoteId)
  const [pendingMaterials, setPendingMaterials] = useState<
    { key: string; materialId: string; qty: string }[]
  >([])
  const pendingMaterialKey = useRef(0)
  const pendingMaterialsRef = useRef(pendingMaterials)
  pendingMaterialsRef.current = pendingMaterials
  const [savingDefaultTax, setSavingDefaultTax] = useState(false)
  const [defaultTaxMessage, setDefaultTaxMessage] = useState('')
  const [defaultTaxError, setDefaultTaxError] = useState('')
  const [notes, setNotes] = useState('')
  const [terms, setTerms] = useState('Net 30')
  const [lines, setLines] = useState<BuilderLine[]>([])
  const [scopeNote, setScopeNote] = useState('')
  const [scopeBusy, setScopeBusy] = useState(false)
  const [scopeError, setScopeError] = useState('')
  const [scopeNotice, setScopeNotice] = useState('')
  const [scopeProposal, setScopeProposal] = useState<ScopeProposalRow[] | null>(null)
  const [scopeUnmatched, setScopeUnmatched] = useState<string[]>([])
  const [scopeReplaceOpen, setScopeReplaceOpen] = useState(false)
  const [scopeReplacesLines, setScopeReplacesLines] = useState(false)
  const [preview, setPreview] = useState<QuotePreview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false)

  const [phoneLayout, setPhoneLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  )
  const [expandedLineKey, setExpandedLineKey] = useState<string | null>(null)
  const [pendingLine, setPendingLine] = useState<BuilderLine | null>(null)
  const [lineDrawerTab, setLineDrawerTab] = useState<'details' | 'materials' | 'extras'>(
    'details',
  )
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draftLine, setDraftLine] = useState<BuilderLine>(createBuilderLine('simple'))
  const [quantityText, setQuantityText] = useState('1')
  const [lineModalError, setLineModalError] = useState('')

  const isEdit = Boolean(quoteId)

  useLayoutEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const apply = () => setPhoneLayout(media.matches)
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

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
          setPartners(
            await collectPages((paging) => catalogService.listPartners({ activeOnly: true, ...paging })),
          )
        } catch {
          setPartners([])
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
            const branch = clientBranch(selected)
            setLocationId(branch.id)
            setSavedLocationName(branch.name)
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

  function lineFitsWork(line: BuilderLine, nextWork: WorkTypeId, nextTypes: string[]) {
    if (!allowedLineKinds(nextWork).includes(line.kind)) return false
    if (!line.serviceId) return true
    const service = services.find((item) => item._id === line.serviceId)
    return service ? serviceFitsWork(service, nextWork, nextTypes) : false
  }

  function chooseWorkType(next: WorkTypeId) {
    const work = workTypeDefinition(next)
    const nextTypes = work && work.projectTypes.length ? [work.projectTypes[0]!.id] : []
    setWorkType(next)
    setProjectTypes(nextTypes)
    setPreview(null)
    setPreviewFailed(false)
    setLines((current) =>
      current
        .filter((line) => lineFitsWork(line, next, nextTypes))
        .map((line) => (isLumpSumWork(next) ? lumpLine(line) : line)),
    )
    if (!expandedLineKey) return
    if (!lineFitsWork(draftLine, next, nextTypes)) {
      closeLineModal()
      return
    }
    if (isLumpSumWork(next)) {
      const rolled = lumpLine(draftLine)
      setDraftLine(rolled)
      setPendingLine(rolled)
      setQuantityText('1')
    }
  }

  function changeProjectTypes(next: ProjectSubtypeId[]) {
    setProjectTypes(next)
    setPreview(null)
    setPreviewFailed(false)
    setLines((current) =>
      current.filter((line) => {
        if (!line.serviceId) return true
        const service = services.find((item) => item._id === line.serviceId)
        return service ? serviceFitsWork(service, workType, next) : false
      }),
    )
    if (!expandedLineKey || !draftLine.serviceId) return
    const service = services.find((item) => item._id === draftLine.serviceId)
    if (service && !serviceFitsWork(service, workType, next)) closeLineModal()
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

  const linesForPreview = useMemo(() => {
    const saved = lines.map((line) => (line.key === expandedLineKey ? draftLine : line))
    const openDraft =
      expandedLineKey && draftLine.key === expandedLineKey && draftLine.name.trim() ? draftLine : null
    if (openDraft && !saved.some((line) => line.key === openDraft.key)) return [...saved, openDraft]
    if (openDraft) return saved
    if (!pendingLine?.name.trim()) return saved
    return [...saved, pendingLine]
  }, [lines, pendingLine, expandedLineKey, draftLine])

  const localSummary = useMemo(
    () =>
      summarizeQuoteLines(
        linesForPreview.map((line) => withVendorFreight(line, vendors)),
        taxPercent,
      ),
    [linesForPreview, vendors, taxPercent],
  )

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
      lines: linesForPreview,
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
      linesForPreview,
    ],
  )

  useEffect(() => {
    if (!clientId || !locationId || !title || linesForPreview.length === 0) {
      setPreview(null)
      setPreviewing(false)
      setPreviewFailed(false)
      return
    }
    let cancelled = false
    setPreviewing(true)
    setPreviewFailed(false)
    const handle = window.setTimeout(() => {
      void quotesService
        .preview(toQuotePayload({ ...payloadBase, status: 'draft' }))
        .then((next) => {
          if (!cancelled) setPreview(next)
        })
        .catch(() => {
          if (!cancelled) {
            setPreview(null)
            setPreviewFailed(true)
          }
        })
        .finally(() => {
          if (!cancelled) setPreviewing(false)
        })
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [payloadBase, clientId, locationId, title, linesForPreview.length])

  function changeTaxPercent(value: string) {
    setTaxPercent(Number(value || 0))
    setDefaultTaxMessage('')
    setDefaultTaxError('')
  }

  function beginTaxEdit() {
    setTaxDraft(formatTaxPercent(taxPercent))
    setDefaultTaxError('')
    setTaxEditing(true)
  }

  function commitTaxEdit() {
    const next = parseTaxDraft(taxDraft)
    if (next === null) return
    changeTaxPercent(String(next))
    setTaxEditing(false)
  }

  function cancelTaxEdit() {
    setTaxDraft(formatTaxPercent(taxPercent))
    setDefaultTaxError('')
    setTaxEditing(false)
  }

  async function saveDefaultTax() {
    const next = taxEditing ? parseTaxDraft(taxDraft) : roundTaxPercent(taxPercent)
    if (!canSetDefaultTax || next === null) return
    setSavingDefaultTax(true)
    setDefaultTaxError('')
    setDefaultTaxMessage('')
    try {
      const updated = await organizationService.update({ settings: { taxPercent: next } })
      const saved = roundTaxPercent(updated.settings?.taxPercent ?? next) ?? next
      setSettings((current) => (current ? { ...current, taxPercent: saved } : current))
      setTaxDraft(formatTaxPercent(saved))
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
    const next = isLumpSumWork(workType) ? lumpLine(created) : created
    setDraftLine(next)
    setQuantityText(next.quantity ? String(next.quantity) : '')
    setPendingLine(next)
    setLineModalError('')
    setLineDrawerTab('details')
    setExpandedLineKey(next.key)
    setPendingMaterials([])
  }

  function addLineFromService(serviceId: string) {
    const service = services.find((item) => item._id === serviceId)
    if (!service || !serviceFitsWork(service, workType, projectTypes)) return
    const created = createBuilderLine(service.pricingMode === 'material' ? 'material' : 'simple')
    const filled = applyServiceToLine(created, service, settings?.overheadPercent ?? 10)
    const next = isLumpSumWork(workType) ? lumpLine(filled) : filled
    if (next.marginMode === 'margin_percent') {
      next.targetMarkupPercent = next.marginPercentInput ?? next.targetMarkupPercent
    }
    setEditingKey(null)
    setDraftLine(next)
    setQuantityText(next.quantity ? String(next.quantity) : '')
    setPendingLine(next)
    setLineModalError('')
    setLineDrawerTab('details')
    setExpandedLineKey(next.key)
    setPendingMaterials([])
  }

  useEffect(() => {
    setScopeProposal(null)
    setScopeUnmatched([])
    setScopeReplacesLines(false)
  }, [workType, projectTypes])

  function openEditLine(line: BuilderLine) {
    setPendingLine(null)
    setEditingKey(line.key)
    const marginMode = line.marginMode ?? (line.kind === 'material' ? 'margin_percent' : 'sell')
    const sellBefore = marginMode === 'sell' ? sellTotalBeforeDiscount(line) : undefined
    const copy: BuilderLine = {
      ...line,
      materials: (line.materials ?? []).map((item) => ({ ...item })),
      extras: (line.extras ?? []).map((item) => ({ ...item })),
      marginMode,
      marginPercentInput:
        marginMode === 'margin_percent' ? targetMarkupFromLine(line) : undefined,
      targetMarkupPercent:
        marginMode === 'margin_percent' ? targetMarkupFromLine(line) : undefined,
      ...(marginMode === 'sell' && sellBefore !== undefined
        ? {
            sellTotalInput: sellBefore,
            sellBeforeDiscount: sellBefore,
            unitSell: unitSellBeforeDiscount({ ...line, sellTotalInput: sellBefore }),
          }
        : { sellTotalInput: undefined }),
    }
    const opened = isLumpSumWork(workType) ? lumpLine(copy) : lockLumpLine(copy)
    setDraftLine(opened)
    setQuantityText(opened.quantity ? String(opened.quantity) : '')
    setLineModalError('')
    setLineDrawerTab(
      line.kind === 'material' && !isLumpSumWork(workType) ? 'materials' : 'details',
    )
    setExpandedLineKey(line.key)
    setPendingMaterials([])
  }

  function closeLineModal() {
    setExpandedLineKey(null)
    setPendingLine(null)
    setEditingKey(null)
    setLineModalError('')
    setLineDrawerTab('details')
    setPendingMaterials([])
  }

  useEffect(() => {
    if (!lines.some((line) => isLumpUnit(line.unit) && line.quantity !== 1)) return
    setLines((current) => current.map((line) => lockLumpLine(line)))
  }, [lines])

  useEffect(() => {
    if (!pendingLine || !isLumpUnit(pendingLine.unit) || pendingLine.quantity === 1) return
    setPendingLine(lockLumpLine(pendingLine))
  }, [pendingLine])

  useEffect(() => {
    if (!isLumpUnit(draftLine.unit) || draftLine.quantity === 1) return
    setDraftLine(lockLumpLine(draftLine))
    setQuantityText('1')
  }, [draftLine])

  useEffect(() => {
    if (!expandedLineKey) return
    const stillVisible =
      pendingLine?.key === expandedLineKey || lines.some((line) => line.key === expandedLineKey)
    if (!stillVisible) closeLineModal()
  }, [expandedLineKey, pendingLine, lines])

  useEffect(() => {
    if (!pendingLine || expandedLineKey !== pendingLine.key) return
    const key = pendingLine.key
    const handle = window.requestAnimationFrame(() => {
      document.querySelector(`[data-expanded-row="${key}"]`)?.scrollIntoView({ block: 'nearest' })
    })
    return () => window.cancelAnimationFrame(handle)
  }, [expandedLineKey, pendingLine])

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
    if (isLumpUnit(service.unit) || isLumpSumWork(workType)) setQuantityText('1')
  }

  function pricedBuilderLine(source: BuilderLine, key: string): BuilderLine {
    const pricedDraft = withVendorFreight(source, vendors)
    const amounts = quoteLineAmounts(pricedDraft)
    const profitDriver = amounts.marginMode === 'margin_percent'
    const preDiscountUnitSell =
      source.quantity > 0 ? roundMoney(amounts.sellBefore / source.quantity) : amounts.sellBefore
    const nextLine: BuilderLine = {
      ...pricedDraft,
      materials: pricedDraft.materials ?? [],
      extras: (pricedDraft.extras ?? []).filter(
        (item) => item.source === 'freight' || item.label.trim(),
      ),
      marginMode: amounts.marginMode === 'margin_amount' ? 'sell' : amounts.marginMode,
      marginPercentInput: profitDriver ? amounts.profit : undefined,
      targetMarkupPercent: profitDriver ? amounts.profit : undefined,
      sellTotalInput: amounts.sellBefore,
      sellBeforeDiscount: amounts.sellBefore,
      unitSell: preDiscountUnitSell,
      materialsCost: amounts.materialsCost,
      labourCost: amounts.labourCost,
      extrasTotal: amounts.extrasTotal,
      overheadAmount: amounts.overheadAmount,
      lineCost: amounts.lineCost,
      lineSell: amounts.lineSell,
      discountAmount: amounts.discount,
      key,
    }
    if (nextLine.lineSell > 0 || nextLine.lineCost > 0) {
      nextLine.marginAmount = Number((nextLine.lineSell - nextLine.lineCost).toFixed(2))
      nextLine.marginPercent = profitOnCostPercent(nextLine.lineCost, nextLine.lineSell)
      nextLine.marginOnSellPercent = marginOnSellPercent(nextLine.lineCost, nextLine.lineSell)
    }
    return nextLine
  }

  function lineFromCatalogService(service: ServiceRecord, quantity: number | null): BuilderLine {
    const created = createBuilderLine(service.pricingMode === 'material' ? 'material' : 'simple')
    const measured = !isLumpUnit(service.unit) && !isLumpSumWork(workType)
    const qty = measured && quantity && quantity > 0 ? quantity : created.quantity
    const filled = applyServiceToLine({ ...created, quantity: qty }, service, settings?.overheadPercent ?? 10)
    if (filled.marginMode === 'margin_percent') {
      filled.targetMarkupPercent = filled.marginPercentInput ?? filled.targetMarkupPercent
    }
    const source = isLumpSumWork(workType) ? lumpLine(filled) : lockLumpLine(filled)
    return pricedBuilderLine(source, source.key)
  }

  function requestScopeServices() {
    if (scopeBusy || !scopeNote.trim()) return
    if (lines.length > 0 || pendingLine) {
      setScopeReplaceOpen(true)
      return
    }
    setScopeReplacesLines(false)
    void findScopeServices(false)
  }

  async function findScopeServices(replace: boolean) {
    const scope = scopeNote.trim()
    if (!scope || scopeBusy) return
    setScopeError('')
    setScopeNotice('')
    setScopeProposal(null)
    setScopeUnmatched([])
    setScopeReplacesLines(replace)
    setScopeBusy(true)
    try {
      const excludeServiceIds = replace
        ? []
        : lines.map((line) => line.serviceId).filter((id): id is string => Boolean(id))
      if (!replace && pendingLine?.serviceId) excludeServiceIds.push(pendingLine.serviceId)
      const result = await quotesService.suggestScopeServices({
        scope,
        workType,
        projectTypes,
        excludeServiceIds,
      })
      const rows = result.services.flatMap((row) => {
        const service = services.find((item) => item._id === row.serviceId)
        if (!service || !serviceFitsWork(service, workType, projectTypes)) return []
        return [
          {
            serviceId: service._id,
            name: service.name,
            unit: service.unit,
            pricingMode: service.pricingMode,
            quantityText:
              isLumpUnit(service.unit) || !row.quantity || row.quantity <= 0 ? '1' : String(row.quantity),
          },
        ]
      })
      setScopeUnmatched(result.unmatched)
      if (rows.length === 0 && result.unmatched.length === 0) {
        setScopeReplacesLines(false)
        setScopeError('No catalog service matches that scope.')
        return
      }
      setScopeProposal(rows)
    } catch (err) {
      setScopeReplacesLines(false)
      setScopeError(getErrorMessage(err))
    } finally {
      setScopeBusy(false)
    }
  }

  function dismissScopeProposal() {
    setScopeProposal(null)
    setScopeUnmatched([])
    setScopeReplacesLines(false)
  }

  function addScopeServices() {
    if (!scopeProposal?.length) return
    const replacing = scopeReplacesLines
    const existing = replacing
      ? new Set<string>()
      : new Set(lines.map((line) => line.serviceId).filter(Boolean))
    const added: BuilderLine[] = []
    for (const row of scopeProposal) {
      if (existing.has(row.serviceId)) continue
      const service = services.find((item) => item._id === row.serviceId)
      if (!service || !serviceFitsWork(service, workType, projectTypes)) continue
      const parsed = Number(row.quantityText)
      const quantity = Number.isFinite(parsed) && parsed > 0 ? parsed : null
      added.push(lineFromCatalogService(service, isLumpUnit(service.unit) ? null : quantity))
      existing.add(service._id)
    }
    if (added.length === 0) {
      setScopeError(
        replacing ? 'No catalog service matches that scope.' : 'Those services are already on the quote.',
      )
      return
    }
    if (replacing) {
      closeLineModal()
      setLines(added)
    } else {
      setLines((current) => [...current, ...added])
    }
    setScopeProposal(null)
    setScopeUnmatched([])
    setScopeReplacesLines(false)
    setScopeNotice(
      replacing
        ? `Replaced the service lines with ${added.length} ${added.length === 1 ? 'service' : 'services'}. Review the lines, then save the quote.`
        : `Added ${added.length} ${added.length === 1 ? 'service' : 'services'}. Review the lines, then save the quote.`,
    )
  }

  function saveLineModal() {
    const source = isLumpSumWork(workType) ? lumpLine(draftLine) : lockLumpLine(draftLine)
    const priceError = quoteLinePriceError(workType, source)
    if (priceError) {
      setLineModalError(priceError)
      return
    }
    const catalogUnit = source.serviceId
      ? services.find((item) => item._id === source.serviceId)?.unit
      : undefined
    const unitError = quoteLineUnitError(
      workType,
      source,
      source.kind === 'custom' ? undefined : catalogUnit,
    )
    if (unitError) {
      setLineModalError(unitError)
      return
    }
    const catalogServiceName = source.serviceId
      ? services.find((item) => item._id === source.serviceId)?.name.trim()
      : ''
    const name = catalogServiceName || source.name.trim()
    if ((source.kind === 'simple' || source.kind === 'material') && !source.serviceId) {
      setLineModalError('Choose a service.')
      setLineDrawerTab('details')
      return
    }
    if (!name) {
      setLineModalError('Name is required.')
      setLineDrawerTab('details')
      return
    }
    const named = { ...source, name }
    const nextLine = pricedBuilderLine(named, editingKey || source.key || newLineKey())

    if (editingKey) {
      setLines((current) =>
        current.map((line) => (line.key === editingKey ? nextLine : line)),
      )
    } else {
      setLines((current) => [...current, nextLine])
    }
    // Drop stale preview so table shows local totals until the next preview response.
    closeLineModal()
  }

  function removeLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key))
    if (expandedLineKey === key || pendingLine?.key === key) closeLineModal()
  }

  function mapSavedLines(saved: QuoteLine[]): BuilderLine[] {
    return saved.map((line) => toBuilderLine(line, workType))
  }

  function manualCostFor(materialId?: string) {
    return catalogMaterials.find((item) => item._id === materialId)?.manualCost
  }

  function applyQuoteBranch(nextId: string, nextName?: string) {
    setLocationId(nextId)
    if (nextName !== undefined) setSavedLocationName(nextName)
    if (vendors.length === 0) return
    setLines((current) =>
      current.map((line) => alignLineVendorRates(line, vendors, nextId, manualCostFor)),
    )
    setDraftLine((current) => alignLineVendorRates(current, vendors, nextId, manualCostFor))
    setPendingLine((current) =>
      current ? alignLineVendorRates(current, vendors, nextId, manualCostFor) : current,
    )
  }

  function designLineMissing() {
    if (!designChoiceSet || designAvailable) return false
    return !lines.some((line) =>
      services.some((service) => service._id === line.serviceId && service.isDesign),
    )
  }

  function addPendingMaterial() {
    pendingMaterialKey.current += 1
    const list = [
      ...pendingMaterialsRef.current,
      { key: String(pendingMaterialKey.current), materialId: '', qty: '1' },
    ]
    pendingMaterialsRef.current = list
    setPendingMaterials(list)
  }

  function updatePendingMaterial(
    key: string,
    patch: { materialId?: string; qty?: string },
    commit: boolean,
  ) {
    const currentRow = pendingMaterialsRef.current.find((item) => item.key === key)
    if (!currentRow) return
    const next = { ...currentRow, ...patch }
    const material = commit
      ? catalogMaterials.find((item) => item._id === next.materialId)
      : undefined
    const qty = Number(next.qty || 1)
    const ready = Boolean(commit && material && Number.isFinite(qty) && qty > 0)
    const list = ready
      ? pendingMaterialsRef.current.filter((item) => item.key !== key)
      : pendingMaterialsRef.current.map((item) => (item.key === key ? next : item))
    pendingMaterialsRef.current = list
    setPendingMaterials(list)
    if (!ready) {
      if (commit && material) setLineModalError('Enter a quantity greater than 0.')
      return
    }
    setLineModalError('')
    setDraftLine((current) => {
      const existing = current.materials.findIndex(
        (item) => item.added && item.materialId === material!._id,
      )
      const materials = [...current.materials]
      if (existing >= 0) {
        const kept = materials[existing]!
        materials[existing] = {
          ...kept,
          qtyPerUnit: Number((kept.qtyPerUnit + qty).toFixed(2)),
        }
      } else {
        materials.push({
          materialId: material!._id,
          materialName: material!.name,
          qtyPerUnit: qty,
          materialUnit: material!.defaultUnit,
          wastagePercent: 0,
          rate: material!.manualCost,
          rateSource: 'manual',
          added: true,
        })
      }
      return withVendorFreight({ ...current, materials }, vendors)
    })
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
    // A saved quote with nothing new to store has no write to do. Returning
    // without an id used to swallow Send to client on a clean draft. Preview
    // already skips this path; Send must still get the existing id.
    if (!quoteDirty && !nextStatus) return quoteId
    const statusToSave =
      nextStatus ?? ((totals?.needsApproval ?? needsApproval) ? 'pending_approval' : 'draft')
    if (statusToSave !== 'draft' && designLineMissing()) {
      setError(DESIGN_SEND_REASON)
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
        closeLineModal()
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
  const awaitingApproval = needsApproval && status === 'pending_approval'
  const fieldsDisabled = isLocked || (isEdit ? !canUpdate : !canCreate)
  useLayoutEffect(() => {
    const element = document.getElementById('quote-scope')
    if (!(element instanceof HTMLTextAreaElement)) return
    const fit = () => {
      if (!element.value) {
        element.style.height = ''
        element.style.overflowY = 'hidden'
        return
      }
      const placeholder = element.placeholder
      element.placeholder = ''
      element.style.height = '0px'
      const next = element.scrollHeight
      const max = 160
      element.style.height = `${Math.min(next, max)}px`
      element.style.overflowY = next > max ? 'auto' : 'hidden'
      element.placeholder = placeholder
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [scopeNote, fieldsDisabled])
  const formReady = Boolean(clientId && locationId && title.trim() && lines.length > 0)
  const selectedClient = clients.find((item) => item._id === clientId)
  const clientHasEmail = Boolean(selectedClient?.email?.trim())
  const hasDesignLine = lines.some((line) =>
    services.some((service) => service._id === line.serviceId && service.isDesign),
  )
  const previewReason = !quoteId && !formReady ? QUOTE_NOT_READY_REASON : null
  const sendReasons = quoteSendReasons({
    ready: formReady,
    hasClient: Boolean(clientId),
    hasEmail: clientHasEmail,
    clientName: selectedClient?.name,
    designAvailable: designChoiceSet ? designAvailable : undefined,
    hasDesignLine,
    locked: isLocked,
    awaitingApproval,
  })
  const sendReason = sendReasons.length ? sendReasons.join(' ') : null
  const saveReason = fieldsDisabled
    ? 'You do not have permission to edit this quote.'
    : !quoteDirty
      ? 'No unsaved changes.'
      : null
  const canShowSend = canSend
  const canShowProceed =
    canManageContracts && status !== 'declined' && status !== 'expired'
  const contractReasons = quoteContractReasons({
    ready: formReady,
    designAvailable: designChoiceSet ? designAvailable : undefined,
    hasDesignLine,
    status,
    needsApproval: needsApproval || Boolean(preview?.needsApproval),
  })
  const contractReason =
    !canShowProceed || linkedContractId || contractReasons.length === 0
      ? null
      : contractReasons.join(' ')
  const actionNotes = formReady
    ? uniqueReasons(...sendReasons, ...(linkedContractId ? [] : contractReasons))
    : []
  const busy = saving || sending || proceeding

  async function openPreview() {
    setError('')
    setNotice('')
    if (!quoteId && !formReady) {
      setError(QUOTE_NOT_READY_REASON)
      return
    }
    // A saved quote with nothing new to store opens immediately. Saving a clean
    // draft returns without an id, which used to swallow the click.
    if (quoteId && (isLocked || !quoteDirty)) {
      navigate(`/app/quotes/${quoteId}/preview`)
      return
    }
    try {
      const id = quoteId
        ? await save(status === 'sent' || status === 'approved' ? status : undefined)
        : await save('draft', { navigate: false })
      if (!id) return
      navigate(`/app/quotes/${id}/preview`)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function markSent() {
    if (sendReason) {
      setError(sendReason)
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
      if (!savedId) {
        setError((current) => current || 'Save this quote before sending it.')
        return
      }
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

  async function removeQuote() {
    if (!quoteId) return
    setRemoving(true)
    setError('')
    try {
      await quotesService.delete(quoteId)
      navigate('/app/quotes', { state: { notice: 'Quote removed.' } })
    } catch (err) {
      setError(getErrorMessage(err))
      setRemoveOpen(false)
    } finally {
      setRemoving(false)
    }
  }

  async function convertToContract() {
    if (linkedContractId) {
      navigate(`/app/contracts/${linkedContractId}`)
      return
    }
    if (contractReason) {
      setError(contractReason)
      return
    }
    setProceeding(true)
    setError('')
    let id = quoteId
    try {
      if (!id || quoteDirty) {
        const savedId = id
          ? await save(status === 'sent' || status === 'approved' ? status : undefined)
          : await save('draft', { navigate: false })
        if (!savedId) {
          setError((current) => current || 'Save this quote before proceeding to a contract.')
          return
        }
        id = savedId
      }
      const created = await contractsService.createFromQuote({ quoteId: id, title, status: 'draft' })
      setLinkedContractId(created._id)
      setStatus('accepted')
      navigate(`/app/contracts/${created._id}`)
    } catch (err) {
      const message = getErrorMessage(err)
      if (!quoteId && id) {
        navigate(`/app/quotes/${id}`, { replace: true, state: { error: message } })
        return
      }
      setError(message)
    } finally {
      setProceeding(false)
    }
  }

  const quoteServiceOptions = useMemo(
    () =>
      services
        .filter((service) => serviceFitsWork(service, workType, projectTypes))
        .map((service) => ({
          value: service._id,
          label: service.isDesign ? `${service.name} · Design` : service.name,
          description: service.pricingMode === 'material' ? `${service.unit} · recipe` : service.unit,
        })),
    [services, workType, projectTypes],
  )

  const previewByKey = useMemo(() => {
    const map = new Map<string, QuoteLine>()
    linesForPreview.forEach((line, index) => {
      const previewLine = preview?.lines?.[index]
      if (previewLine) map.set(line.key, previewLine)
    })
    return map
  }, [linesForPreview, preview])

  const tableLines = pendingLine ? [...lines, pendingLine] : lines

  function shownLineFigures(line: BuilderLine) {
    if (line.key === expandedLineKey) {
      const amounts = quoteLineAmounts(withVendorFreight(draftLine, vendors))
      return {
        quantity: isLumpUnit(draftLine.unit) ? 1 : draftLine.quantity,
        unit: draftLine.unit,
        cost: amounts.lineCost,
        sell: amounts.lineSell,
        profit: profitOnCostPercent(amounts.lineCost, amounts.lineSell),
        marginOnSell: marginOnSellPercent(amounts.lineCost, amounts.lineSell),
      }
    }
    const preview = previewByKey.get(line.key)
    const cost = preview?.lineCost ?? line.lineCost
    const sell = preview?.lineSell ?? line.lineSell
    return {
      quantity: line.quantity,
      unit: line.unit,
      cost,
      sell,
      profit: preview?.marginPercent ?? profitOnCostPercent(cost, sell),
      marginOnSell: preview?.marginOnSellPercent ?? marginOnSellPercent(cost, sell),
    }
  }

  const lineColumns: Array<DataTableColumn<BuilderLine>> = [
    {
      id: 'index',
      header: '#',
      className: 'w-[3%]',
      cell: (line) => {
        const index = tableLines.findIndex((item) => item.key === line.key)
        return <span className="font-semibold text-muted">{index + 1}</span>
      },
    },
    {
      id: 'name',
      header: 'Service / line',
      className: 'w-[16%] min-w-0',
      cell: (line) => {
        const shown = line.key === expandedLineKey ? draftLine : line
        const included = (shown.inclusions ?? []).map((item) => item.trim()).filter(Boolean)
        return (
          <TableName
            dense
            className="w-full max-w-full"
            name={shown.name || 'Untitled line'}
            description={
              shown.partnerId && included.length
                ? `${included.length} included item${included.length === 1 ? '' : 's'}`
                : shown.description
            }
          />
        )
      },
    },
    {
      id: 'kind',
      header: 'Type',
      className: 'w-[18%]',
      cell: (line) => (
        <div className="flex items-center gap-1">
          <Badge variant="muted" className="whitespace-nowrap">
            {lumpQuote && line.kind !== 'custom' ? 'Lump sum' : lineKindLabel(line.kind)}
          </Badge>
          {line.lowMargin || previewByKey.get(line.key)?.lowMargin ? (
            <Tooltip
              content={`Profit is below the ${settings?.minMarginPercent ?? 30}% minimum, so this quote needs approval before it can be sent.`}
              label="Low margin"
            >
              <Badge variant="warning">Low</Badge>
            </Tooltip>
          ) : null}
        </div>
      ),
    },
    {
      id: 'qty',
      header: 'Qty',
      className: 'w-[9%]',
      cell: (line) => {
        const shown = shownLineFigures(line)
        return (
          <span className="whitespace-nowrap">
            {shown.quantity} {shown.unit}
          </span>
        )
      },
    },
    {
      id: 'cost',
      header: 'Cost',
      className: 'w-[12%]',
      cell: (line) => (
        <span className="whitespace-nowrap tabular-nums">
          {money(shownLineFigures(line).cost)}
        </span>
      ),
    },
    {
      id: 'sell',
      header: 'Sell',
      className: 'w-[12%]',
      cell: (line) => (
        <span className="whitespace-nowrap tabular-nums">
          {money(shownLineFigures(line).sell)}
        </span>
      ),
    },
    {
      id: 'margin',
      header: 'Profit%',
      className: 'w-[20%] whitespace-nowrap',
      cell: (line) => {
        const shown = shownLineFigures(line)
        const profit = shown.profit
        const onSell = shown.marginOnSell
        return (
          <span className="whitespace-nowrap tabular-nums">
            {(profit || 0).toFixed(1)}%
            <span className="ml-1.5 text-xs font-normal text-muted">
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
            className="size-7"
            aria-label="Remove line"
            tone="danger"
            disabled={fieldsDisabled || busy}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              if (pendingLine?.key === line.key) closeLineModal()
              else removeLine(line.key)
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

  const branchChoices = selectedClient
    ? clientLocationRefs(selectedClient).map((ref) => {
        const id = typeof ref === 'string' ? ref : ref._id
        const known = locations.find((location) => location.id === id)
        const name =
          known?.name ||
          (typeof ref === 'string' ? '' : ref.name) ||
          (id === locationId ? savedLocationName : '') ||
          'Branch'
        return { id, name }
      })
    : locations.map((location) => ({ id: location.id, name: location.name }))
  const locationChoices =
    locationId && !branchChoices.some((location) => location.id === locationId)
      ? [...branchChoices, { id: locationId, name: savedLocationName || 'Current branch' }]
      : branchChoices

  const savedDefaultTax = settings?.taxPercent
  const activeTaxRounded = taxEditing ? parseTaxDraft(taxDraft) : roundTaxPercent(taxPercent)
  const taxIsValid = activeTaxRounded !== null
  const taxMatchesDefault =
    savedDefaultTax !== undefined &&
    activeTaxRounded !== null &&
    sameTaxPercent(activeTaxRounded, savedDefaultTax)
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
    defaultTaxHint = `Turn this on to start new quotes at ${formatTaxPercent(activeTaxRounded ?? taxPercent)}%. They currently start at ${formatTaxPercent(savedDefaultTax)}%.`
  }

  // Pulses only when a preview is in flight and there are no lines to price.
  // A missing client, branch, or project name skips the request; that is not loading.
  const summaryLoading = previewing && !preview && linesForPreview.length === 0
  const summaryText = (value: number) => (previewFailed ? '—' : money(value))
  const totals = previewFailed ? null : (preview ?? localSummary)
  const subtotal = totals?.subtotal ?? 0
  const discount = totals?.totalDiscount ?? 0
  const adjustedSubtotal = subtotal - discount
  const estimatedCost = totals?.totalCost ?? 0
  const profitPercent = totals?.averageMarginPercent ?? 0
  const sellAfterDiscount = adjustedSubtotal
  const marginOnSell =
    estimatedCost > 0 && sellAfterDiscount > 0
      ? marginOnSellPercent(estimatedCost, sellAfterDiscount)
      : 0
  const discountShare = subtotal > 0 ? (discount / subtotal) * 100 : 0
  const showMaterialTabs = !lumpQuote && draftLine.kind === 'material'
  const materialCount = draftLine.materials.length
  const extrasCount =
    draftLine.extras.filter((item) => item.source !== 'freight').length +
    withVendorFreight(draftLine, vendors).extras.filter((item) => item.source === 'freight')
      .length
  const scopeColumns: Array<DataTableColumn<ScopeProposalRow>> = [
    {
      id: 'name',
      header: 'Service',
      className: 'min-w-0',
      cell: (row) => (
        <TableName
          dense
          name={row.name}
          description={row.pricingMode === 'material' ? `Material recipe · ${row.unit}` : `Simple rate · ${row.unit}`}
        />
      ),
    },
    {
      id: 'qty',
      header: 'Quantity',
      className: 'w-32',
      cell: (row) => (
        <Input
          aria-label={`Quantity for ${row.name}`}
          type="number"
          min="0"
          step="0.01"
          size="xs"
          disabled={isLumpUnit(row.unit)}
          value={row.quantityText}
          className="text-right tabular-nums"
          onChange={(event) => {
            const quantityText = event.target.value
            setScopeProposal((current) =>
              current?.map((item) =>
                item.serviceId === row.serviceId ? { ...item, quantityText } : item,
              ) ?? null,
            )
          }}
        />
      ),
    },
    {
      id: 'actions',
      header: '',
      className: 'w-12',
      cell: (row) => (
        <div className="flex justify-end">
          <IconButton
            className="size-7"
            aria-label={`Remove ${row.name}`}
            tone="danger"
            onClick={() =>
              setScopeProposal(
                (current) => current?.filter((item) => item.serviceId !== row.serviceId) ?? null,
              )
            }
          >
            <X className="size-3.5" />
          </IconButton>
        </div>
      ),
    },
  ]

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
        <form className="flex w-full min-w-0 flex-col cultivate-reveal xl:h-[calc(100dvh-3rem)] xl:overflow-hidden" onSubmit={onSubmit}>
        <Stack className="gap-2 xl:min-h-0 xl:flex-1 xl:overflow-hidden">
          <PageHeader
              breadcrumbs={[crumb.crm, crumb.quotes, crumb.here(quoteNumber || 'New')]}
              icon={<FileText className="size-5" />}
              title="Quote Builder"
              description="Pick services, set margin, then email the quote or proceed to a contract."
              className="shrink-0"
              onRefresh={() => setReloadKey((value) => value + 1)}
              refreshing={loading}
              meta={
                <>
                  <Badge variant={quoteStatusVariant(status)} icon={<Tag className="size-3" />}>
                    {quoteStatusLabel(status)}
                  </Badge>
                  {(needsApproval || totals?.needsApproval) &&
                  (status === 'draft' || status === 'pending_approval') ? (
                    <Badge variant="warning" icon={<AlertTriangle className="size-3" />}>
                      Low margin or discount over the limit
                    </Badge>
                  ) : null}
                </>
              }
              actions={
                <>
                  <DisabledHint reason={busy ? null : previewReason}>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={busy || Boolean(previewReason)}
                      onClick={() => void openPreview()}
                    >
                      <Eye className="size-3.5" />
                      Preview
                    </Button>
                  </DisabledHint>
                  {canShowSend ? (
                    <DisabledHint reason={busy ? null : sendReason}>
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        disabled={busy || Boolean(sendReason)}
                        onClick={() => void markSent()}
                      >
                        <Send className="size-3.5" />
                        {sending ? 'Sending…' : status === 'sent' ? 'Resend to client' : 'Send to client'}
                      </Button>
                    </DisabledHint>
                  ) : null}
                  {canShowProceed ? (
                    <DisabledHint reason={busy ? null : contractReason}>
                      <Button
                        type="button"
                        size="xs"
                        variant="secondary"
                        disabled={busy || Boolean(contractReason)}
                        onClick={() => void convertToContract()}
                      >
                        <FileSignature className="size-3.5" />
                        {proceeding
                          ? 'Proceeding…'
                          : linkedContractId
                            ? 'View contract'
                            : 'Proceed to contract'}
                      </Button>
                    </DisabledHint>
                  ) : null}
                  {!isLocked ? (
                    <DisabledHint reason={busy ? null : saveReason}>
                      <Button
                        type="submit"
                        size="xs"
                        disabled={busy || fieldsDisabled || !quoteDirty}
                        variant={status === 'pending_approval' ? 'secondary' : 'primary'}
                      >
                        <Save className="size-3.5" />
                        {saving
                          ? 'Saving…'
                          : quoteDirty &&
                              (status === 'pending_approval' || needsApproval || totals?.needsApproval)
                            ? 'Save for approval'
                            : status === 'pending_approval'
                              ? 'Sent for approval'
                              : 'Save draft'}
                      </Button>
                    </DisabledHint>
                  ) : null}
                  {quoteId && canUpdate && status !== 'accepted' ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={busy || removing}
                      onClick={() => setRemoveOpen(true)}
                    >
                      <Trash2 className="size-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </>
              }
            />

          {isLocked ? (
            <Alert variant="info" persistent>
              This quote is {quoteStatusLabel(status).toLowerCase()}. It is read-only. Use Preview to open the client document
              {linkedContractId
                ? ', or View contract to open the linked contract.'
                : canShowProceed
                  ? ', or Proceed to contract if one has not been created yet.'
                  : '.'}
            </Alert>
          ) : null}
          {notice ? (
            <Alert variant="success" onClose={() => setNotice('')}>
              {notice}
            </Alert>
          ) : null}
          {error ? <Alert variant="error">{error}</Alert> : null}
          {actionNotes.length ? (
            <Alert variant="warning" persistent>
              {actionNotes.join(' ')}
            </Alert>
          ) : null}

          <div className="grid w-full min-w-0 grid-cols-1 items-start gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_18rem] xl:grid-rows-[minmax(0,1fr)] xl:overflow-hidden">
          <div className="flex min-w-0 flex-col gap-2 xl:h-full xl:min-h-0">
          <Panel className="min-w-0 shrink-0 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Field size="xs" label="Client" htmlFor="quote-client" requiredMark>
                <Select
                  leadingIcon={<User className="size-3.5" />}
                  id="quote-client"
                  required
                  disabled={fieldsDisabled}
                  value={clientId}
                  onChange={(event) => {
                    const next = event.target.value
                    setClientId(next)
                    const selected = clients.find((item) => item._id === next)
                    if (selected) {
                      if (!clientLocationIds(selected).includes(locationId)) {
                        const branch = clientBranch(selected)
                        applyQuoteBranch(branch.id, branch.name)
                      }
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
              <Field size="xs" label="Assigned Branch" htmlFor="quote-location" requiredMark>
                <Select
                  leadingIcon={<MapPin className="size-3.5" />}
                  id="quote-location"
                  required
                  disabled={fieldsDisabled}
                  value={locationId}
                  onChange={(event) => applyQuoteBranch(event.target.value)}
                >
                  {locationChoices.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field size="xs" label="Work type" htmlFor="quote-work-type">
                <Select
                  leadingIcon={<HardHat className="size-3.5" />}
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
                <Field size="xs" label="Project types" htmlFor="quote-project-types">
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
              <Field size="xs" label="Quote date" htmlFor="quote-date">
                <Input
                  leadingIcon={<Calendar className="size-3.5" />}
                  id="quote-date"
                  type="date"
                  disabled={fieldsDisabled}
                  value={quoteDate}
                  onChange={(event) => setQuoteDate(event.target.value)}
                />
              </Field>
              <Field size="xs" label="Valid until" htmlFor="quote-valid">
                <Input
                  leadingIcon={<Calendar className="size-3.5" />}
                  id="quote-valid"
                  type="date"
                  disabled={fieldsDisabled}
                  value={validUntil}
                  onChange={(event) => setValidUntil(event.target.value)}
                />
              </Field>
              <Field
                size="xs"
                className="sm:col-span-2 lg:col-span-2"
                label="Project / quote name"
                htmlFor="quote-title"
                requiredMark
              >
                <Input
                  leadingIcon={<FileText className="size-3.5" />}
                  id="quote-title"
                  required
                  disabled={fieldsDisabled}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Smith Residence — Backyard Renovation"
                />
              </Field>
              {!fieldsDisabled ? (
                <div className="flex items-start gap-2 sm:col-span-2 lg:col-span-4">
                  <Field size="xs" className="min-w-0 flex-1" label="Job scope" htmlFor="quote-scope">
                    <Textarea
                      id="quote-scope"
                      rows={1}
                      value={scopeNote}
                      disabled={scopeBusy}
                      placeholder="400 SF Holland paver patio with polymeric sand, plus irrigation startup"
                      className="h-7 min-h-7 resize-none overflow-hidden py-1 leading-4"
                      onChange={(event) => setScopeNote(event.target.value)}
                    />
                  </Field>
                  <Button
                    type="button"
                    size="xs"
                    className="mt-[19px] h-7 shrink-0"
                    disabled={scopeBusy || busy || !scopeNote.trim()}
                    onClick={requestScopeServices}
                  >
                    <Sparkles className="size-3.5" />
                    {scopeBusy ? 'Finding…' : 'Find services'}
                  </Button>
                </div>
              ) : null}
            </div>
            {!fieldsDisabled && !scopeProposal && (scopeError || scopeNotice) ? (
              <div className="mt-2 space-y-2">
                {scopeError ? <Alert variant="error">{scopeError}</Alert> : null}
                {scopeNotice ? (
                  <Alert variant="success" onClose={() => setScopeNotice('')}>
                    {scopeNotice}
                  </Alert>
                ) : null}
              </div>
            ) : null}
          </Panel>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
            <div className="cultivate-bar shrink-0">
              <strong className="text-xs font-bold">Service lines</strong>
              {!fieldsDisabled ? (
                <div className="cultivate-actions">
                  <SearchableSelect
                    id="quote-add-service"
                    variant="field"
                    size="xs"
                    className="w-56 sm:w-64"
                    value=""
                    disabled={busy}
                    onChange={addLineFromService}
                    placeholder="Search services"
                    emptyText="No services match"
                    options={quoteServiceOptions}
                  />
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => openAddLine('custom')}
                    icon={<Plus className="size-3.5" />}
                  >
                    Custom service
                  </Button>
                </div>
              ) : null}
            </div>
            {phoneLayout ? (
              tableLines.length === 0 ? (
                <div className="cultivate-table-shell">
                  <EmptyState compact icon={<FileText className="size-5" />} className="py-10">
                    No services yet. Search for a service or add a custom service.
                  </EmptyState>
                </div>
              ) : (
                <div className="space-y-2">
                  {tableLines.map((line) => {
                    const shown = line.key === expandedLineKey ? draftLine : line
                    const figures = shownLineFigures(line)
                    const open = expandedLineKey === line.key
                    const lowMargin = line.lowMargin || previewByKey.get(line.key)?.lowMargin
                    return (
                      <article key={line.key} className="cultivate-glass rounded-[18px] p-3">
                        <div className="flex items-start gap-2">
                          <button
                            type="button"
                            className="min-w-0 flex-1 rounded-lg py-0.5 text-left"
                            onClick={() => {
                              if (open) {
                                closeLineModal()
                                return
                              }
                              if (pendingLine && line.key === pendingLine.key) {
                                setExpandedLineKey(line.key)
                                return
                              }
                              openEditLine(line)
                            }}
                          >
                            <p className="text-sm font-semibold text-ink">
                              {shown.name || 'Untitled line'}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {lumpQuote && line.kind !== 'custom' ? 'Lump sum' : lineKindLabel(line.kind)}
                              {' · '}
                              {figures.quantity} {figures.unit}
                            </p>
                          </button>
                          {lowMargin ? <Badge variant="warning">Low</Badge> : null}
                          <IconButton
                            className="size-10"
                            aria-label="Remove line"
                            tone="danger"
                            disabled={fieldsDisabled || busy}
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              if (pendingLine?.key === line.key) closeLineModal()
                              else removeLine(line.key)
                            }}
                          >
                            <Trash2 className="size-4" />
                          </IconButton>
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <dt className="text-muted">Cost</dt>
                            <dd className="font-semibold tabular-nums">{money(figures.cost)}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Sell</dt>
                            <dd className="font-semibold tabular-nums">{money(figures.sell)}</dd>
                          </div>
                          <div>
                            <dt className="text-muted">Profit</dt>
                            <dd className="font-semibold tabular-nums">
                              {(figures.profit || 0).toFixed(1)}%
                            </dd>
                          </div>
                        </dl>
                        {open ? (
                          <div className="mt-3 border-t border-line pt-3">{quoteLineEditor()}</div>
                        ) : null}
                      </article>
                    )
                  })}
                </div>
              )
            ) : (
            <DataTable
              fit
              compact
              bodyScroll
              className="min-h-0 flex-1"
              columns={lineColumns}
              data={tableLines}
              getRowId={(line) => line.key}
              expandedId={expandedLineKey}
              onExpandedChange={(id, row) => {
                if (!id || !row) {
                  closeLineModal()
                  return
                }
                if (pendingLine && row.key === pendingLine.key) {
                  setExpandedLineKey(id)
                  return
                }
                openEditLine(row)
              }}
              renderExpanded={() => quoteLineEditor()}
              emptyIcon={<FileText className="size-5" />}
              emptyMessage="No services yet. Search for a service or add a custom service."
            />
            )}
          </div>
          </div>

          <div className="flex min-h-0 flex-col gap-3 xl:h-full xl:overflow-y-auto">
            <SectionCard
              density="compact"
              icon={<DollarSign />}
              title="Quote summary"
              className="h-fit min-w-0 shrink-0"
              bodyClassName="pt-1"
              aria-busy={previewing || summaryLoading}
              actions={previewing || summaryLoading ? <Spinner className="size-3.5" /> : undefined}
            >
              {previewFailed ? (
                <p className="mt-2 text-xs font-medium text-danger" role="alert">
                  The quote total could not be calculated.
                </p>
              ) : null}
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="font-semibold tabular-nums">
                    {summaryLoading ? <span className="inline-block h-4 w-16 animate-pulse rounded-md bg-forest-500/15" /> : summaryText(subtotal)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Discount</dt>
                  <dd
                    className={
                      !summaryLoading && discount > 0
                        ? 'font-semibold text-danger tabular-nums'
                        : 'font-semibold tabular-nums'
                    }
                  >
                    {summaryLoading ? (
                      <span className="inline-block h-4 w-16 animate-pulse rounded-md bg-forest-500/15" />
                    ) : discount > 0 ? (
                      summaryText(-discount)
                    ) : (
                      summaryText(0)
                    )}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt>
                    <span className="text-muted">Adjusted subtotal</span>
                    {!summaryLoading && discount > 0 ? (
                      <span className="mt-0.5 block text-xs text-muted">
                        {formatTaxPercent(discountShare)}% discount
                      </span>
                    ) : null}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {summaryLoading ? <span className="inline-block h-4 w-16 animate-pulse rounded-md bg-forest-500/15" /> : summaryText(adjustedSubtotal)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">Estimated cost</dt>
                  <dd className="font-semibold tabular-nums">
                    {summaryLoading ? <span className="inline-block h-4 w-16 animate-pulse rounded-md bg-forest-500/15" /> : summaryText(estimatedCost)}
                  </dd>
                </div>
                <div className="rounded-xl bg-[#e7f6ea] px-2.5 py-1.5 dark:bg-forest-500/15">
                  <div className="flex items-start justify-between gap-3">
                    <dt>
                      <span className="font-medium text-forest-800 dark:text-forest-200">
                        Estimated profit%
                      </span>
                      {summaryLoading ? (
                        <span className="mt-1 block h-3 w-28 animate-pulse rounded-md bg-forest-700/15" />
                      ) : previewFailed ? null : (
                        <span className="mt-0.5 block text-xs text-forest-700/80 dark:text-forest-300/80">
                          On cost. Margin on sell {marginOnSell.toFixed(1)}%
                        </span>
                      )}
                    </dt>
                    <dd className="text-base font-bold text-[#128a22] tabular-nums dark:text-forest-300">
                      {summaryLoading ? (
                        <span className="inline-block h-6 w-14 animate-pulse rounded-md bg-forest-700/15" />
                      ) : previewFailed ? (
                        '—'
                      ) : (
                        `${profitPercent.toFixed(1)}%`
                      )}
                    </dd>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex min-w-0 items-center gap-1 text-muted">
                    {taxEditing ? (
                      <>
                        <span className="shrink-0">Tax</span>
                        <Input
                          id="tax-percent"
                          type="text"
                          inputMode="decimal"
                          size="xs"
                          className="w-16"
                          aria-label="Tax percent"
                          disabled={fieldsDisabled}
                          value={taxDraft}
                          onChange={(event) => {
                            setTaxDraft(decimalFieldText(event.target.value))
                            setDefaultTaxMessage('')
                            setDefaultTaxError('')
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              commitTaxEdit()
                            } else if (event.key === 'Escape') {
                              event.preventDefault()
                              cancelTaxEdit()
                            }
                          }}
                        />
                        <span className="shrink-0">%</span>
                        <button
                          type="button"
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[#128a22] hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/10"
                          aria-label="Save tax"
                          disabled={fieldsDisabled || !taxIsValid}
                          onClick={commitTaxEdit}
                        >
                          <Check className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted hover:bg-black/5 hover:text-ink disabled:opacity-40 dark:hover:bg-white/10"
                          aria-label="Cancel tax edit"
                          disabled={fieldsDisabled}
                          onClick={cancelTaxEdit}
                        >
                          <X className="size-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span>Tax {formatTaxPercent(taxPercent)}%</span>
                        <button
                          type="button"
                          className="inline-flex size-6 items-center justify-center rounded-md text-muted hover:bg-black/5 hover:text-ink disabled:opacity-40 dark:hover:bg-white/10"
                          aria-label="Edit tax"
                          disabled={fieldsDisabled}
                          onClick={beginTaxEdit}
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      </>
                    )}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {summaryLoading ? <span className="inline-block h-4 w-16 animate-pulse rounded-md bg-forest-500/15" /> : summaryText(totals?.taxAmount ?? 0)}
                  </dd>
                </div>
                {taxEditing ? (
                  <div className="space-y-1">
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
                        className={
                          taxMatchesDefault && canSetDefaultTax ? 'cursor-default opacity-100' : undefined
                        }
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
                ) : null}
                <div className="flex items-center gap-1.5 pt-0.5">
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
                {designChoiceSet && !designAvailable && !hasDesignLine ? (
                  <div className="text-xs text-muted">{DESIGN_SEND_REASON}</div>
                ) : null}
                <div className="flex items-baseline justify-between gap-3 pt-1">
                  <dt className="text-sm font-semibold">Total</dt>
                  <dd className="text-lg font-extrabold text-[#128a22] tabular-nums dark:text-forest-300">
                    {summaryLoading ? (
                      <span className="inline-block h-7 w-20 animate-pulse rounded-md bg-[#128a22]/15" />
                    ) : (
                      summaryText(totals?.grandTotal ?? 0)
                    )}
                  </dd>
                </div>
              </dl>
              <div className="mt-3">
              <DisabledHint reason={busy ? null : previewReason} className="w-full">
                <Button
                  type="button"
                  size="xs"
                  className="w-full"
                  disabled={busy || Boolean(previewReason)}
                  onClick={() => void openPreview()}
                >
                  <Eye className="size-3.5" />
                  Preview
                </Button>
              </DisabledHint>
              </div>
            </SectionCard>
            <div className="grid shrink-0 grid-cols-1 gap-2">
              <Field size="xs" label="Notes" htmlFor="quote-notes">
                <Textarea
                  leadingIcon={<FileText className="size-3.5" />}
                  id="quote-notes"
                  disabled={fieldsDisabled}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </Field>
              <Field size="xs" label="Terms & conditions" htmlFor="quote-terms">
                <Textarea
                  leadingIcon={<FileText className="size-3.5" />}
                  id="quote-terms"
                  disabled={fieldsDisabled}
                  value={terms}
                  onChange={(event) => setTerms(event.target.value)}
                />
              </Field>
            </div>
          </div>
          </div>
        </Stack>
      </form>
      <ConfirmDialog
        open={scopeReplaceOpen}
        onClose={() => setScopeReplaceOpen(false)}
        onConfirm={() => {
          setScopeReplaceOpen(false)
          void findScopeServices(true)
        }}
        title="Replace the service lines?"
        description="This scope builds a new list and replaces every service line on the quote."
        confirmLabel="Replace lines"
        tone="danger"
      />
      <ConfirmDialog
        open={removeOpen}
        onClose={() => {
          if (!removing) setRemoveOpen(false)
        }}
        onConfirm={() => void removeQuote()}
        icon={<Trash2 className="size-5" />}
        title="Remove quote?"
        description={
          quoteNumber
            ? `${quoteNumber}${title.trim() ? ` · ${title.trim()}` : ''}`
            : 'This quote will disappear from the list.'
        }
        confirmLabel="Remove quote"
        busyLabel="Removing…"
        busy={removing}
      >
        <p className="text-sm text-muted">
          {linkedContractId
            ? 'This quote has a linked contract and cannot be removed until that is handled.'
            : 'The quote is soft-deleted. Removal is blocked when a contract or project already uses it.'}
        </p>
      </ConfirmDialog>
      <Modal
        open={scopeProposal !== null}
        onClose={dismissScopeProposal}
        size="lg"
        icon={<Sparkles className="size-5" />}
        title={scopeReplacesLines ? 'Replace service lines' : 'Add suggested services'}
        description={
          scopeReplacesLines
            ? 'These catalog services match the job scope. Confirming replaces every service line on the quote.'
            : 'These catalog services match the job scope. Review the quantities, then add them to the quote.'
        }
        footer={
          <>
            <Button type="button" variant="outline" onClick={dismissScopeProposal}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!scopeProposal?.length}
              onClick={addScopeServices}
              icon={<Check className="size-4" />}
            >
              {scopeReplacesLines
                ? `Replace lines${scopeProposal?.length ? ` (${scopeProposal.length})` : ''}`
                : scopeProposal?.length === 1
                  ? 'Add 1 service'
                  : `Add ${scopeProposal?.length ?? 0} services`}
            </Button>
          </>
        }
      >
        {scopeProposal ? (
          <div className="space-y-3">
            {scopeError ? <Alert variant="error">{scopeError}</Alert> : null}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="forest">
                {scopeProposal.length} {scopeProposal.length === 1 ? 'match' : 'matches'}
              </Badge>
              {scopeUnmatched.length > 0 ? (
                <Badge variant="warning">
                  {scopeUnmatched.length} not in the catalog
                </Badge>
              ) : null}
            </div>
            <DataTable
              compact
              columns={scopeColumns}
              data={scopeProposal}
              getRowId={(row) => row.serviceId}
              emptyMessage="No catalog service matches this scope."
            />
            {scopeUnmatched.length > 0 ? (
              <div className="rounded-2xl border border-amber-300/45 bg-amber-50/70 px-3.5 py-3 dark:border-amber-400/30 dark:bg-amber-500/10">
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-200">Not in the catalog</p>
                <ul className="mt-2 space-y-1">
                  {scopeUnmatched.map((phrase) => (
                    <li key={phrase} className="text-sm text-ink">
                      {phrase}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  )

  function quoteLineEditor() {
    const outdoorPrice = workType === 'outdoor'
    const priced = quoteLineAmounts(withVendorFreight(draftLine, vendors))
    const editor = outdoorEditorAmounts(draftLine, priced)
    const discountActive =
      (draftLine.discountType === 'percent' || draftLine.discountType === 'amount') &&
      (draftLine.discountValue || 0) > 0
    const costFormula = editor.showCostFormula
      ? rateFormula(editor.cost, editor.costQuantity)
      : undefined
    const sellFormula = editor.showSellFormula
      ? rateFormula(editor.sell, editor.sellQuantity)
      : undefined
    const profitHint = discountActive
      ? `After discount ${profitOnCostPercent(priced.lineCost, priced.lineSell).toFixed(1)}%`
      : undefined
    const sellHint =
      [sellFormula, discountActive ? 'Before discount' : undefined].filter(Boolean).join(' · ') ||
      undefined

    function setLineCost(value: number) {
      if (draftLine.partnerId) {
        patchDraft({ partnerRate: value })
        return
      }
      if (draftLine.kind === 'material') return
      patchDraft({ unitCost: value })
    }

    function setLineSell(value: number) {
      const qtyFactor = isLumpUnit(draftLine.unit) ? 1 : lineQtyFactor(draftLine.kind, draftLine.quantity || 0)
      patchDraft({
        marginMode: 'sell',
        unitSell: value,
        sellTotalInput: extendRate(value, qtyFactor),
        marginPercentInput: undefined,
        targetMarkupPercent: undefined,
      })
    }

    function setLineProfit(value: number) {
      patchDraft({
        marginMode: 'margin_percent',
        marginPercentInput: value,
        targetMarkupPercent: value,
        sellTotalInput: undefined,
      })
    }

    function rollIntoLump(unit: string) {
      const amounts = quoteLineAmounts(withVendorFreight(draftLine, vendors))
      const rolledCost = roundMoney(amounts.directCost + amounts.overheadAmount)
      setQuantityText('1')
      setLineDrawerTab('details')
      patchDraft({
        unit,
        quantity: 1,
        kind: draftLine.kind === 'custom' ? 'custom' : 'simple',
        materials: [],
        extras: (draftLine.extras ?? []).filter((item) => item.source !== 'freight'),
        overheadPercent: 0,
        ...(draftLine.partnerId
          ? { partnerRate: amounts.directCost, partnerUnit: unit }
          : { unitCost: rolledCost }),
        labourCost: amounts.labourTotal,
        marginMode: 'sell',
        sellTotalInput: amounts.sellBefore,
        unitSell: amounts.sellBefore,
        marginPercentInput: undefined,
        targetMarkupPercent: undefined,
      })
    }

    function onDraftUnit(unit: string) {
      const next = unit.trim().toUpperCase()
      const current = (draftLine.unit ?? '').trim().toUpperCase()
      if (!next || next === current) return
      const serviceUnit =
        services.find((item) => item._id === draftLine.serviceId)?.unit?.trim().toUpperCase() ?? ''
      const nextLump = isLumpUnit(next)
      const wasLump = isLumpUnit(current)
      const recipeLeavesItsUnit = draftLine.kind === 'material' && nextLump && next !== serviceUnit
      if (recipeLeavesItsUnit || (nextLump && !wasLump)) {
        rollIntoLump(next)
        return
      }
      if (wasLump && !nextLump) setQuantityText(draftLine.quantity ? String(draftLine.quantity) : '1')
      patchDraft({
        unit: next,
        ...(draftLine.partnerId ? { partnerUnit: next } : {}),
      })
    }

    const scopeControl = (
      <Field size="xs" label="Scope / description" htmlFor="draft-scope" className="w-full">
        <Input
          leadingIcon={<FileText className="size-3.5" />}
          id="draft-scope"
          value={draftLine.description ?? ''}
          onChange={(event) => patchDraft({ description: event.target.value })}
          placeholder="What the client sees on the PDF"
        />
      </Field>
    )

    const lineService = services.find((item) => item._id === draftLine.serviceId)
    const customLine = draftLine.kind === 'custom'
    const partnerRole = lineService?.isDesign ? 'designer' : 'subcontractor'
    const partnerChoices = customLine
      ? partners
          .filter((partner) => partner.isActive !== false && partner.roles.includes('subcontractor'))
          .map((partner) => ({
            value: partner._id,
            label: partner.name,
            description: partner.specialty || partnerTradesLabel(partner) || undefined,
          }))
      : lineService
        ? partners
            .filter(
              (partner) =>
                partner.isActive !== false &&
                partner.roles.includes(partnerRole) &&
                partner.services.some((item) => item.serviceId === lineService._id),
            )
            .map((partner) => {
              const offer = partner.services.find((item) => item.serviceId === lineService._id)
              const trade = partner.roles.includes('subcontractor') ? partnerTradesLabel(partner) : ''
              const price = offer ? partnerRateLabel(offer.rate, lineService.unit) : ''
              return {
                value: partner._id,
                label: partner.name,
                description: [trade, price].filter(Boolean).join(' · ') || undefined,
              }
            })
        : []
    if (
      draftLine.partnerId &&
      !partnerChoices.some((option) => option.value === draftLine.partnerId)
    ) {
      partnerChoices.unshift({
        value: draftLine.partnerId,
        label: draftLine.partnerName || 'Selected partner',
        description:
          draftLine.partnerRate != null
            ? partnerRateLabel(draftLine.partnerRate, draftLine.unit || draftLine.partnerUnit)
            : undefined,
      })
    }

    function onPartnerChange(partnerId: string) {
      if (!partnerId) {
        patchDraft({
          partnerId: undefined,
          partnerName: undefined,
          partnerRate: undefined,
          partnerUnit: undefined,
        })
        return
      }
      const partner = partners.find((item) => item._id === partnerId)
      const offer = lineService
        ? partner?.services.find((item) => item.serviceId === lineService._id)
        : undefined
      patchDraft({
        partnerId,
        partnerName: partner?.name ?? draftLine.partnerName,
        partnerRate: quotePartnerRate(draftLine.unit, customLine ? undefined : lineService?.unit, offer?.rate),
        partnerUnit: draftLine.unit,
      })
    }

    const savedPartnerRate = (() => {
      if (!draftLine.partnerId || !lineService) return undefined
      const partner = partners.find((item) => item._id === draftLine.partnerId)
      const offer = partner?.services.find((item) => item.serviceId === lineService._id)
      if (offer?.rate == null || offer.rate <= 0) return undefined
      const applied = quotePartnerRate(draftLine.unit, lineService.unit, offer.rate)
      return applied > 0 ? applied : undefined
    })()
    const costFromPartner =
      savedPartnerRate != null &&
      roundMoney(draftLine.partnerRate ?? 0) === roundMoney(savedPartnerRate)
    const partnerHint = costFromPartner ? partnerPriceHint(draftLine) : undefined
    const costHint = costFromPartner
      ? costFormula
        ? `From ${draftLine.partnerName || 'partner'} · ${costFormula}`
        : partnerHint
      : costFormula

    const unitChoices =
      quoteLineUnitChoices({
        workType,
        kind: draftLine.kind,
        serviceUnit: customLine ? undefined : lineService?.unit,
      }) ?? []
    const unitOptions =
      draftLine.unit && !unitChoices.includes(draftLine.unit)
        ? [draftLine.unit, ...unitChoices]
        : unitChoices

    const discountField = (
      <Field size="xs" label="Discount %" htmlFor="draft-disc">
        <DecimalInput
          leadingIcon={<Percent className="size-3.5" />}
          id="draft-disc"
          value={draftLine.discountType === 'percent' ? draftLine.discountValue : 0}
          onValueChange={(discountValue) =>
            patchDraft({
              discountType: 'percent',
              discountValue,
            })
          }
        />
      </Field>
    )

    return (
      <div
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            event.target instanceof HTMLElement &&
            event.target.tagName !== 'TEXTAREA'
          ) {
            event.preventDefault()
          }
        }}
      >
        <Stack className="gap-2.5">
          {lineModalError ? <Alert variant="error">{lineModalError}</Alert> : null}

          {showMaterialTabs ? (
            <SegmentedControl
              size="sm"
              items={lineDrawerTabs}
              value={lineDrawerTab}
              onChange={(id) => setLineDrawerTab(id as 'details' | 'materials' | 'extras')}
            />
          ) : null}

          <fieldset disabled={fieldsDisabled} className="min-w-0 space-y-3 border-0 p-0">

          {!showMaterialTabs || lineDrawerTab === 'details' ? (
            <>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div
                className={
                  lineService || customLine
                    ? 'grid grid-cols-1 gap-2.5 sm:col-span-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7.5rem_7.5rem] lg:col-span-4'
                    : 'contents'
                }
              >
                {(draftLine.kind === 'simple' || draftLine.kind === 'material') && (
                  <Field
                    size="xs"
                    label="Service"
                    htmlFor="draft-service"
                    className={lineService ? undefined : 'lg:col-span-2'}
                  >
                    <SearchableSelect
                      leadingIcon={<Layers3 className="size-3.5" />}
                      id="draft-service"
                      value={draftLine.serviceId ?? ''}
                      onChange={onDraftServiceChange}
                      placeholder="Select service"
                      searchPlaceholder="Search services"
                      emptyLabel="Select service"
                      options={quoteServiceOptions}
                    />
                  </Field>
                )}
                {lineService ? (
                  <Field
                    size="xs"
                    label={lineService.isDesign ? 'Designer' : 'Subcontractor'}
                    htmlFor="draft-partner"
                  >
                    <SearchableSelect
                      id="draft-partner"
                      size="xs"
                      value={draftLine.partnerId ?? ''}
                      emptyLabel="None"
                      placeholder={lineService.isDesign ? 'Select designer' : 'Select subcontractor'}
                      searchPlaceholder="Search partners"
                      emptyText="No partners perform this service"
                      options={partnerChoices}
                      onChange={onPartnerChange}
                    />
                  </Field>
                ) : null}
                {draftLine.kind === 'custom' ? (
                  <Field size="xs" label="Name" htmlFor="draft-name" requiredMark>
                    <Input
                      leadingIcon={<FileText className="size-3.5" />}
                      id="draft-name"
                      required
                      value={draftLine.name}
                      onChange={(event) => patchDraft({ name: event.target.value })}
                    />
                  </Field>
                ) : null}
                {customLine ? (
                  <Field size="xs" label="Subcontractor" htmlFor="draft-partner">
                    <SearchableSelect
                      id="draft-partner"
                      size="xs"
                      value={draftLine.partnerId ?? ''}
                      emptyLabel="None"
                      placeholder="Select subcontractor"
                      searchPlaceholder="Search subcontractors"
                      emptyText="No subcontractors yet"
                      options={partnerChoices}
                      onChange={onPartnerChange}
                    />
                  </Field>
                ) : null}
                {lumpQuote ? (
                  <Field size="xs" label="Quantity" htmlFor="draft-qty">
                    <Input
                      leadingIcon={<Hash className="size-3.5" />}
                      id="draft-qty"
                      value="1"
                      disabled
                      readOnly
                    />
                  </Field>
                ) : (
                  <>
                    {isLumpUnit(draftLine.unit) ? (
                      <Field size="xs" label="Quantity" htmlFor="draft-qty">
                        <Input
                          leadingIcon={<Hash className="size-3.5" />}
                          id="draft-qty"
                          value="1"
                          disabled
                          readOnly
                        />
                      </Field>
                    ) : (
                      <Field size="xs" label="Quantity" htmlFor="draft-qty">
                        <Input
                          leadingIcon={<Hash className="size-3.5" />}
                          id="draft-qty"
                          type="text"
                          inputMode="decimal"
                          value={quantityText}
                          onChange={(event) => {
                            const text = quantityFieldText(event.target.value)
                            const quantity = quantityFromText(text)
                            setQuantityText(text)
                            const keepProfit = draftLine.marginMode === 'margin_percent'
                            const qtyFactor = lineQtyFactor(draftLine.kind, quantity)
                            patchDraft({
                              quantity,
                              ...(keepProfit
                                ? { sellTotalInput: undefined }
                                : {
                                    marginMode: 'sell' as const,
                                    sellTotalInput: extendRate(draftLine.unitSell, qtyFactor),
                                  }),
                            })
                          }}
                        />
                      </Field>
                    )}
                    <Field size="xs" label="Unit" htmlFor="draft-unit">
                      <Select
                        leadingIcon={<Ruler className="size-3.5" />}
                        id="draft-unit"
                        size="xs"
                        value={draftLine.unit}
                        onChange={(event) => onDraftUnit(event.target.value)}
                      >
                        {unitOptions.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </>
                )}
              </div>

              {outdoorPrice && priced ? (
                <div
                  className={`grid grid-cols-1 gap-2.5 sm:col-span-2 sm:grid-cols-2 md:grid-cols-3 lg:col-span-4 ${showMaterialTabs ? 'lg:grid-cols-7' : 'lg:grid-cols-6'}`}
                >
                  <LinePriceBar
                    cost={editor.cost}
                    costReadOnly={draftLine.kind === 'material' && !draftLine.partnerId}
                    costTitle={
                      draftLine.partnerId
                        ? 'Partner rate for this service'
                        : draftLine.kind === 'material'
                          ? 'Materials on this line'
                          : undefined
                    }
                    costHint={costHint}
                    labour={priced.labourCost}
                    labourHint={
                      priced.labourCost > 0 && priced.labourQty !== 1
                        ? rateFormula(priced.labourCost, priced.labourQty)
                        : undefined
                    }
                    sell={editor.sell}
                    profit={priced.profit}
                    profitHint={profitHint}
                    sellHint={sellHint}
                    onCost={setLineCost}
                    onLabour={(value) => patchDraft({ labourCost: value })}
                    onSell={setLineSell}
                    onProfit={setLineProfit}
                    afterLabour={
                      showMaterialTabs ? (
                        <Field
                          size="xs"
                          label="Overhead %"
                          htmlFor="draft-oh-outdoor"
                          hint={
                            draftLine.partnerId
                              ? 'Not applied while a partner sets the cost'
                              : undefined
                          }
                        >
                          <DecimalInput
                            leadingIcon={<Percent className="size-3.5" />}
                            id="draft-oh-outdoor"
                            readOnly={Boolean(draftLine.partnerId)}
                            value={draftLine.overheadPercent}
                            onValueChange={(overheadPercent) => patchDraft({ overheadPercent })}
                          />
                        </Field>
                      ) : null
                    }
                  />
                  {discountField}
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[11px] text-muted">Total</span>
                    <span className="flex h-7 items-center text-xs font-semibold tabular-nums text-[#128a22] dark:text-forest-300">
                      {money(priced.lineCost)}
                    </span>
                  </div>
                </div>
              ) : null}

              {!outdoorPrice && (draftLine.kind === 'simple' || draftLine.kind === 'custom') ? (
                <>
                  <Field
                    size="xs"
                    label={lumpQuote || draftLine.partnerId ? 'Cost' : 'Unit cost'}
                    htmlFor="draft-cost"
                    hint={partnerHint}
                  >
                    <DecimalInput
                      leadingIcon={<DollarSign className="size-3.5" />}
                      id="draft-cost"
                      value={draftLine.partnerId ? priced.directCost : draftLine.unitCost}
                      onValueChange={setLineCost}
                    />
                  </Field>
                  <Field
                    size="xs"
                    label={lumpQuote ? 'Sell' : 'Unit sell'}
                    htmlFor="draft-sell"
                  >
                    <DecimalInput
                      leadingIcon={<DollarSign className="size-3.5" />}
                      id="draft-sell"
                      value={draftLine.unitSell}
                      onValueChange={(unitSell) => {
                        patchDraft({
                          unitSell,
                          marginMode: 'sell',
                          sellTotalInput: Number((unitSell * draftLine.quantity).toFixed(2)),
                        })
                      }}
                    />
                  </Field>
                </>
              ) : null}

              {!outdoorPrice && showMaterialTabs ? (
                <>
                    <Field
                      size="xs"
                      label="Labour"
                      htmlFor="draft-labour"
                      hint={
                        priced.labourCost > 0 && priced.labourQty !== 1
                          ? rateFormula(priced.labourCost, priced.labourQty)
                          : undefined
                      }
                    >
                      <DecimalInput
                        leadingIcon={<DollarSign className="size-3.5" />}
                        id="draft-labour"
                        value={draftLine.labourCost}
                        onValueChange={(labourCost) => patchDraft({ labourCost })}
                      />
                    </Field>
                    <Field
                      size="xs"
                      label="Overhead %"
                      htmlFor="draft-oh"
                      hint={draftLine.partnerId ? 'Not applied while a partner sets the cost' : undefined}
                    >
                      <DecimalInput
                        leadingIcon={<Percent className="size-3.5" />}
                        id="draft-oh"
                        readOnly={Boolean(draftLine.partnerId)}
                        value={draftLine.overheadPercent}
                        onValueChange={(overheadPercent) => patchDraft({ overheadPercent })}
                      />
                    </Field>
                    <Field size="xs" label="Target profit %" htmlFor="draft-margin">
                      <DecimalInput
                        leadingIcon={<Percent className="size-3.5" />}
                        id="draft-margin"
                        allowNegative
                        value={draftLine.marginPercentInput ?? 40}
                        onValueChange={(marginPercentInput) =>
                          patchDraft({
                            marginMode: 'margin_percent',
                            marginPercentInput,
                          })
                        }
                      />
                    </Field>
                    {discountField}
                </>
              ) : null}

              <div className="min-w-0 sm:col-span-2 lg:col-span-4">
                <div className="w-full sm:w-1/2">
                  {draftLine.partnerId ? (
                    <IncludedScopeList
                      items={draftLine.inclusions ?? []}
                      onChange={(inclusions) => patchDraft({ inclusions })}
                    />
                  ) : (
                    scopeControl
                  )}
                </div>
              </div>

              {!outdoorPrice && !showMaterialTabs ? discountField : null}
            </div>
            </>
          ) : null}

          {showMaterialTabs && lineDrawerTab === 'materials' ? (
            <div className="space-y-3">
              {draftLine.partnerId ? (
                <p className="text-xs text-muted">
                  {draftLine.partnerName || 'The partner'} sets this line&apos;s cost. These
                  materials stay on the line and are not added on top.
                </p>
              ) : null}
              {draftLine.materials.length === 0 ? (
                <p className="text-xs text-muted">
                  Pick a service on Details to load the recipe materials.
                </p>
              ) : (
                <div className="overflow-hidden rounded-lg border border-line">
                  <div className="max-h-48 overflow-auto">
                    <table className="w-full min-w-[36rem] border-collapse text-xs md:min-w-full">
                      <thead>
                        <tr className="cultivate-table-head text-left text-xs text-white">
                          <th className="px-2.5 py-1 font-semibold">Material</th>
                          <th className="px-2.5 py-1 font-semibold whitespace-nowrap">Type</th>
                          <th className="px-2.5 py-1 font-semibold">Qty</th>
                          <th className="px-2.5 py-1 font-semibold">Rate</th>
                          <th className="px-2.5 py-1 font-semibold">Cost</th>
                          <th className="w-10 px-1.5 py-1" aria-label="Actions" />
                        </tr>
                      </thead>
                      <tbody>
                        {draftLine.materials.map((material, materialIndex) => {
                          const offers = offersForBranch(vendors, material, locationId)
                          const staleDays = settings?.rateStaleDays ?? 30
                          const stale =
                            material.rateSource === 'vendor' &&
                            isRateStale(material.rateUpdatedAt, staleDays)
                          return (
                            <tr
                              key={`${material.materialName}-${materialIndex}`}
                              className="border-b border-line last:border-b-0"
                            >
                              <td className="max-w-[16rem] px-2.5 py-1 align-middle">
                                <strong className="block truncate text-xs text-ink">
                                  {material.materialName}
                                </strong>
                              </td>
                              <td className="px-2.5 py-1 align-middle whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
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
                              </td>
                              <td className="px-2.5 py-1 align-middle">
                                {material.added ? (
                                    <DecimalInput
                                    size="xs"
                                    id={`added-qty-${materialIndex}`}
                                    aria-label={`Quantity for ${material.materialName}`}
                                    value={material.qtyPerUnit}
                                    onValueChange={(qtyPerUnit) => {
                                      const next = [...draftLine.materials]
                                      next[materialIndex] = {
                                        ...material,
                                        qtyPerUnit,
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
                              <td className="min-w-[9rem] px-2.5 py-1 align-middle">
                                <Select
                                  size="xs"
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
                              <td className="px-2.5 py-1 align-middle">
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
                                  <DecimalInput
                                    size="xs"
                                    id={`material-rate-${materialIndex}`}
                                    aria-label={`Manual cost for ${material.materialName}`}
                                    value={material.rate}
                                    onValueChange={(rate) => {
                                      const next = [...draftLine.materials]
                                      next[materialIndex] = {
                                        ...material,
                                        rate,
                                        rateSource: 'manual',
                                      }
                                      patchDraft({ materials: next })
                                    }}
                                  />
                                )}
                              </td>
                              <td className="px-1.5 py-1 align-middle">
                                {material.added ? (
                                  <IconButton
                                    className="size-7 max-md:size-10"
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
              <div className="w-full sm:w-1/2">
                {pendingMaterials.length > 0 ? (
                  <div className="space-y-2">
                    {pendingMaterials.map((row, index) => (
                      <div key={row.key} className="flex items-center gap-2">
                        <SearchableSelect
                          className="min-w-0 flex-1"
                          leadingIcon={<Package className="size-3.5" />}
                          id={`extra-material-${row.key}`}
                          size="xs"
                          value={row.materialId}
                          onChange={(materialId) => updatePendingMaterial(row.key, { materialId }, true)}
                          placeholder="Select material"
                          searchPlaceholder="Search materials"
                          emptyLabel="Select material"
                          options={catalogMaterials
                            .filter((item) => item.isActive)
                            .map((item) => materialPickerOption(item))}
                        />
                        <Input
                          size="xs"
                          className="w-20 shrink-0"
                          id={`extra-material-qty-${row.key}`}
                          aria-label={`Qty (job total) for material ${index + 1}`}
                          title="Job total. This quantity does not multiply by the line quantity."
                          placeholder="Qty"
                          type="text"
                          inputMode="decimal"
                          value={row.qty}
                          onChange={(event) =>
                            updatePendingMaterial(
                              row.key,
                              { qty: decimalFieldText(event.target.value) },
                              false,
                            )
                          }
                          onBlur={(event) =>
                            updatePendingMaterial(
                              row.key,
                              { qty: decimalFieldText(event.target.value) },
                              true,
                            )
                          }
                        />
                        <IconButton
                          className="size-7"
                          aria-label={`Remove material row ${index + 1}`}
                          tone="danger"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setLineModalError('')
                            const list = pendingMaterialsRef.current.filter(
                              (item) => item.key !== row.key,
                            )
                            pendingMaterialsRef.current = list
                            setPendingMaterials(list)
                          }}
                        >
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="mt-2 flex items-center gap-1.5">
                  <Button type="button" variant="outline" size="xs" onClick={addPendingMaterial}>
                    <Plus className="size-3.5" />
                    Add material
                  </Button>
                  <Tooltip
                    content="Job-specific materials stay on this quote only, not on the service recipe. Their quantity is a job total and does not multiply by the line quantity."
                    label="About added materials"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {showMaterialTabs && lineDrawerTab === 'extras' ? (
            <div className="w-full sm:w-1/2">
              <p className="text-xs font-semibold text-ink">Extra costs</p>
              {withVendorFreight(draftLine, vendors)
                .extras.filter((item) => item.source === 'freight')
                .map((extra) => (
                  <div
                    key={`freight-${extra.vendorId}`}
                    className="mt-1.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="min-w-0 truncate">{extra.label}</span>
                    <span className="shrink-0 tabular-nums">{money(extra.amount)}</span>
                  </div>
                ))}
              {draftLine.extras.filter((item) => item.source !== 'freight').length === 0 &&
              withVendorFreight(draftLine, vendors).extras.every(
                (item) => item.source !== 'freight',
              ) ? (
                <p className="mt-1.5 text-xs text-muted">
                  Equipment, disposal, permits. Vendor delivery is added here automatically.
                </p>
              ) : null}
              <div className="mt-1.5 space-y-2">
                {draftLine.extras
                  .filter((item) => item.source !== 'freight')
                  .map((extra, extraIndex) => (
                    <div key={`extra-${extraIndex}`} className="flex items-center gap-2">
                      <Input
                        size="xs"
                        leadingIcon={<FileText className="size-3.5" />}
                        aria-label={`Extra cost ${extraIndex + 1}`}
                        placeholder="Equipment, disposal, permit"
                        value={extra.label}
                        onChange={(event) => {
                          const manual = draftLine.extras.filter(
                            (item) => item.source !== 'freight',
                          )
                          manual[extraIndex] = { ...extra, label: event.target.value }
                          patchDraft({ extras: manual })
                        }}
                      />
                      <DecimalInput
                        size="xs"
                        className="w-24 shrink-0"
                        leadingIcon={<DollarSign className="size-3.5" />}
                        aria-label={`Extra cost amount ${extraIndex + 1}`}
                        value={extra.amount}
                        onValueChange={(amount) => {
                          const manual = draftLine.extras.filter(
                            (item) => item.source !== 'freight',
                          )
                          manual[extraIndex] = {
                            ...extra,
                            amount,
                          }
                          patchDraft({ extras: manual })
                        }}
                      />
                      <IconButton
                        className="size-7"
                        aria-label={`Remove extra cost ${extraIndex + 1}`}
                        tone="danger"
                        onClick={() =>
                          patchDraft({
                            extras: draftLine.extras
                              .filter((item) => item.source !== 'freight')
                              .filter((_, index) => index !== extraIndex),
                          })
                        }
                      >
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </div>
                  ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="mt-2"
                onClick={() =>
                  patchDraft({
                    extras: [
                      ...draftLine.extras.filter((item) => item.source !== 'freight'),
                      { label: '', amount: 0, source: 'manual' },
                    ],
                  })
                }
              >
                <Plus className="size-3.5" />
                Add extra
              </Button>
            </div>
          ) : null}
          </fieldset>
          {!fieldsDisabled ? (
            <div className="flex justify-end gap-2">
              <Button type="button" size="xs" variant="ghost" onClick={closeLineModal}>
                Cancel
              </Button>
              <Button type="button" size="xs" onClick={saveLineModal} icon={<Check className="size-3.5" />}>
                {editingKey ? 'Save changes' : 'Add to quote'}
              </Button>
            </div>
          ) : null}
        </Stack>
      </div>
    )
  }
}
