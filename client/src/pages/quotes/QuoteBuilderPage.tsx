import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { FileDown, FileSignature, Pencil, Plus, Save, Send, Trash2 } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Panel,
  Select,
  Stack,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import type { ClientRecord } from '../../types/client'
import type { ServiceRecord } from '../../types/catalog'
import {
  emptyQuoteLine,
  money,
  PROJECT_TYPE_OPTIONS,
  toQuotePayload,
  type QuoteLine,
  type QuoteLineKind,
  type QuoteProjectType,
  type QuoteRecord,
  type QuoteSettings,
  type QuoteStatus,
} from '../../types/quote'

type BuilderLine = QuoteLine & { key: string }

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function addDaysIso(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function newLineKey() {
  return crypto.randomUUID()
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
    case 'stage':
      return 'Stage'
    case 'custom':
      return 'Custom'
    default:
      return kind
  }
}

function applyServiceToLine(
  line: BuilderLine,
  service: ServiceRecord,
  overheadPercent: number,
): BuilderLine {
  const kind: QuoteLineKind =
    service.pricingMode === 'material'
      ? 'material'
      : service.pricingMode === 'stage'
        ? 'stage'
        : 'simple'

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
        ? (service.recipe ?? []).map((item) => ({
            materialName: item.materialName,
            qtyPerUnit: item.qtyPerUnit,
            materialUnit: item.materialUnit || 'EA',
            wastagePercent: item.wastagePercent || 0,
            rate: item.manualCost || 0,
          }))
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
  const navigate = useNavigate()
  const locations = useAuthStore((state) => state.locations)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canCreate = hasPermission('quotes.create')
  const canUpdate = hasPermission('quotes.update')
  const canSend = hasPermission('quotes.send')
  const canManageContracts = hasPermission('contracts.manage')

  const [clients, setClients] = useState<ClientRecord[]>([])
  const [services, setServices] = useState<ServiceRecord[]>([])
  const [settings, setSettings] = useState<QuoteSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [quoteNumber, setQuoteNumber] = useState<string | null>(null)
  const [status, setStatus] = useState<QuoteStatus>('draft')
  const [needsApproval, setNeedsApproval] = useState(false)

  const [clientId, setClientId] = useState(params.get('clientId') ?? '')
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [projectType, setProjectType] = useState<QuoteProjectType>('landscape')
  const [quoteDate, setQuoteDate] = useState(todayIso())
  const [validUntil, setValidUntil] = useState(addDaysIso(30))
  const [taxPercent, setTaxPercent] = useState(8)
  const [notes, setNotes] = useState('')
  const [terms, setTerms] = useState('Net 30')
  const [lines, setLines] = useState<BuilderLine[]>([])
  const [preview, setPreview] = useState<{
    subtotal: number
    totalDiscount: number
    totalCost: number
    totalMargin: number
    taxAmount: number
    grandTotal: number
    averageMarginPercent: number
    needsApproval: boolean
    lines: QuoteLine[]
  } | null>(null)

  const [lineModalOpen, setLineModalOpen] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [draftLine, setDraftLine] = useState<BuilderLine>(createBuilderLine('simple'))
  const [lineModalError, setLineModalError] = useState('')

  const isEdit = Boolean(quoteId)

  useEffect(() => {
    async function boot() {
      setLoading(true)
      try {
        const [clientsRes, servicesRes, settingsRes] = await Promise.all([
          api.get<{ success: boolean; data: ClientRecord[] }>('/clients'),
          api.get<{ success: boolean; data: ServiceRecord[] }>('/catalog/services'),
          api.get<{ success: boolean; data: QuoteSettings }>('/quotes/settings'),
        ])
        setClients(clientsRes.data.data)
        setServices(servicesRes.data.data)
        setSettings(settingsRes.data.data)
        setTaxPercent(settingsRes.data.data.taxPercent)
        setTerms(settingsRes.data.data.defaultPaymentTerms)
        setValidUntil(addDaysIso(settingsRes.data.data.quoteValidityDays))

        if (quoteId) {
          const { data } = await api.get<{ success: boolean; data: QuoteRecord }>(
            `/quotes/${quoteId}`,
          )
          const quote = data.data
          setQuoteNumber(quote.quoteNumber)
          setStatus(quote.status)
          setNeedsApproval(quote.needsApproval)
          setClientId(typeof quote.clientId === 'string' ? quote.clientId : quote.clientId._id)
          setLocationId(
            typeof quote.locationId === 'string' ? quote.locationId : quote.locationId._id,
          )
          setTitle(quote.title)
          setProjectType(quote.projectType)
          setQuoteDate(quote.quoteDate ? quote.quoteDate.slice(0, 10) : todayIso())
          setValidUntil(quote.validUntil ? quote.validUntil.slice(0, 10) : addDaysIso(30))
          setTaxPercent(quote.taxPercent)
          setNotes(quote.notes ?? '')
          setTerms(quote.terms ?? settingsRes.data.data.defaultPaymentTerms)
          setLines(
            quote.lines.map((line) => ({
              ...emptyQuoteLine(line.kind),
              ...line,
              key: line._id ?? newLineKey(),
              marginMode: line.kind === 'material' ? 'margin_percent' : 'sell',
              marginPercentInput:
                line.kind === 'material' ? line.marginPercent : undefined,
              sellTotalInput: line.lineSell,
            })),
          )
        } else if (params.get('clientId')) {
          const selected = clientsRes.data.data.find((item) => item._id === params.get('clientId'))
          if (selected) {
            setClientId(selected._id)
            const loc =
              typeof selected.locationId === 'string'
                ? selected.locationId
                : selected.locationId._id
            setLocationId(loc)
            setTitle(`${selected.name} — Quote`)
          }
        }
        setError('')
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
      }
    }
    void boot()
  }, [quoteId])

  const payloadBase = useMemo(
    () => ({
      clientId,
      locationId,
      title,
      projectType,
      quoteDate: new Date(quoteDate).toISOString(),
      validUntil: new Date(validUntil).toISOString(),
      taxPercent,
      notes,
      terms,
      lines,
    }),
    [clientId, locationId, title, projectType, quoteDate, validUntil, taxPercent, notes, terms, lines],
  )

  useEffect(() => {
    if (!clientId || !locationId || !title || lines.length === 0) return
    const handle = window.setTimeout(() => {
      void api
        .post('/quotes/preview', toQuotePayload({ ...payloadBase, status: 'draft' }))
        .then((res) => setPreview(res.data.data))
        .catch(() => undefined)
    }, 350)
    return () => window.clearTimeout(handle)
  }, [payloadBase])

  function openAddLine(kind: QuoteLineKind) {
    setEditingKey(null)
    setDraftLine(createBuilderLine(kind))
    setLineModalError('')
    setLineModalOpen(true)
  }

  function openEditLine(line: BuilderLine) {
    setEditingKey(line.key)
    setDraftLine({
      ...line,
      materials: (line.materials ?? []).map((item) => ({ ...item })),
      extras: (line.extras ?? []).map((item) => ({ ...item })),
    })
    setLineModalError('')
    setLineModalOpen(true)
  }

  function closeLineModal() {
    setLineModalOpen(false)
    setEditingKey(null)
    setLineModalError('')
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
    setDraftLine((current) =>
      applyServiceToLine(current, service, settings?.overheadPercent ?? 10),
    )
  }

  function saveLineModal() {
    if (!draftLine.name.trim()) {
      setLineModalError('Name is required.')
      return
    }

    const sellTotal = Number((draftLine.unitSell * draftLine.quantity).toFixed(2))
    const discount =
      draftLine.discountType === 'percent'
        ? (sellTotal * (draftLine.discountValue || 0)) / 100
        : draftLine.discountType === 'amount'
          ? draftLine.discountValue || 0
          : 0
    const nextLine: BuilderLine = {
      ...draftLine,
      materials: draftLine.materials ?? [],
      extras: draftLine.extras ?? [],
      marginMode: draftLine.kind === 'material' ? draftLine.marginMode : 'sell',
      sellTotalInput: sellTotal,
      // Keep table totals in sync until preview returns.
      lineCost: Number((draftLine.unitCost * draftLine.quantity).toFixed(2)),
      lineSell: Number(Math.max(0, sellTotal - discount).toFixed(2)),
      key: editingKey || draftLine.key || newLineKey(),
    }
    if (nextLine.lineSell > 0) {
      nextLine.marginAmount = Number((nextLine.lineSell - nextLine.lineCost).toFixed(2))
      nextLine.marginPercent = Number(
        (((nextLine.lineSell - nextLine.lineCost) / nextLine.lineSell) * 100).toFixed(2),
      )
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
    return saved.map((line) => ({
      ...emptyQuoteLine(line.kind),
      ...line,
      key: line._id ?? newLineKey(),
      marginMode: line.kind === 'material' ? ('margin_percent' as const) : ('sell' as const),
      marginPercentInput: line.kind === 'material' ? line.marginPercent : undefined,
      sellTotalInput: line.lineSell,
    }))
  }

  async function save(nextStatus?: 'draft' | 'pending_approval' | 'approved' | 'sent') {
    if (!canCreate && !canUpdate) return
    setSaving(true)
    setError('')
    try {
      const body = toQuotePayload({
        ...payloadBase,
        status: nextStatus ?? (needsApproval ? 'pending_approval' : 'draft'),
      })
      if (isEdit && quoteId) {
        const { data } = await api.patch<{ success: boolean; data: QuoteRecord }>(
          `/quotes/${quoteId}`,
          body,
        )
        setQuoteNumber(data.data.quoteNumber)
        setStatus(data.data.status)
        setNeedsApproval(data.data.needsApproval)
        setLines(mapSavedLines(data.data.lines))
      } else {
        const { data } = await api.post<{ success: boolean; data: QuoteRecord }>('/quotes', body)
        navigate(`/app/quotes/${data.data._id}`, { replace: true })
      }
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

  async function downloadPdf() {
    if (!quoteId) {
      await save()
      return
    }
    const response = await api.get(`/quotes/${quoteId}/pdf`, { responseType: 'blob' })
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${quoteNumber || 'quote'}.pdf`
    anchor.click()
    window.URL.revokeObjectURL(url)
  }

  async function markSent() {
    if (!quoteId) {
      await save('sent')
      return
    }
    setSaving(true)
    try {
      await save()
      const { data } = await api.post<{ success: boolean; data: QuoteRecord }>(
        `/quotes/${quoteId}/send`,
      )
      setStatus(data.data.status)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function convertToContract() {
    if (!quoteId) return
    setSaving(true)
    setError('')
    try {
      const { data } = await api.post<{ success: boolean; data: { _id: string } }>(
        '/contracts/from-quote',
        { quoteId, title, status: 'draft' },
      )
      navigate(`/app/contracts/${data.data._id}`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const canConvert =
    Boolean(quoteId) &&
    canManageContracts &&
    (status === 'approved' || status === 'sent' || status === 'accepted')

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
      className: 'w-12',
      cell: (line) => {
        const index = lines.findIndex((item) => item.key === line.key)
        return <span className="font-semibold text-muted">{index + 1}</span>
      },
    },
    {
      id: 'name',
      header: 'Service / line',
      cell: (line) => (
        <div className="min-w-[12rem]">
          <strong className="text-ink">{line.name || 'Untitled line'}</strong>
          {line.description ? (
            <div className="mt-0.5 line-clamp-1 text-sm text-muted">{line.description}</div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'kind',
      header: 'Type',
      className: 'w-28',
      cell: (line) => (
        <div className="flex flex-wrap gap-1">
          <Badge variant="muted">{lineKindLabel(line.kind)}</Badge>
          {line.lowMargin || previewByKey.get(line.key)?.lowMargin ? (
            <Badge variant="warning">Low</Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: 'qty',
      header: 'Qty',
      className: 'w-20',
      cell: (line) => (
        <span>
          {line.quantity} {line.unit}
        </span>
      ),
    },
    {
      id: 'cost',
      header: 'Cost',
      className: 'w-24',
      cell: (line) => money(previewByKey.get(line.key)?.lineCost ?? line.lineCost),
    },
    {
      id: 'sell',
      header: 'Sell',
      className: 'w-24',
      cell: (line) => money(previewByKey.get(line.key)?.lineSell ?? line.lineSell),
    },
    {
      id: 'margin',
      header: 'Margin',
      className: 'w-24',
      cell: (line) => {
        const margin = previewByKey.get(line.key)?.marginPercent ?? line.marginPercent
        return `${(margin || 0).toFixed(1)}%`
      },
    },
    {
      id: 'actions',
      header: '',
      className: 'w-24',
      cell: (line) => (
        <div
          className="flex items-center justify-end gap-1"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <IconButton
            aria-label="Edit line"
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

  if (loading) {
    return <PageHeader title="Quote Builder" description="Loading…" />
  }

  const totals = preview
  const modalTitle = editingKey
    ? 'Edit line item'
    : draftLine.kind === 'stage'
      ? 'Add stage line'
      : draftLine.kind === 'custom'
        ? 'Add custom line'
        : 'Add service'

  return (
    <>
      <form onSubmit={onSubmit}>
        <Stack className="gap-5">
          <div>
            <PageHeader
              breadcrumbs={[crumb.crm, crumb.quotes, crumb.here(quoteNumber || 'New')]}
              title="Quote Builder"
              description="Pick services, cost the work, set margin, then generate a client-facing PDF."
              actions={
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving || !quoteId}
                    onClick={() => void downloadPdf()}
                  >
                    <FileDown className="size-4" />
                    Quote PDF
                  </Button>
                  {canSend ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void markSent()}
                    >
                      <Send className="size-4" />
                      Mark sent
                    </Button>
                  ) : null}
                  {canConvert ? (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void convertToContract()}
                    >
                      <FileSignature className="size-4" />
                      Convert to contract
                    </Button>
                  ) : null}
                  <Button type="submit" disabled={saving || (!canCreate && !canUpdate)}>
                    <Save className="size-4" />
                    {saving ? 'Saving…' : 'Save draft'}
                  </Button>
                </div>
              }
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {quoteNumber ? <Badge variant="forest">{quoteNumber}</Badge> : null}
              <Badge variant={status === 'pending_approval' ? 'warning' : 'muted'}>{status}</Badge>
              {needsApproval || totals?.needsApproval ? (
                <Badge variant="warning">Below min margin — needs approval</Badge>
              ) : null}
            </div>
          </div>

          {error ? <Alert variant="error">{error}</Alert> : null}

          <Panel>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <Field label="Client" htmlFor="quote-client" requiredMark>
                <Select
                  id="quote-client"
                  required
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
              <Field label="Location" htmlFor="quote-location" requiredMark>
                <Select
                  id="quote-location"
                  required
                  value={locationId}
                  onChange={(event) => setLocationId(event.target.value)}
                >
                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Project type" htmlFor="quote-type">
                <Select
                  id="quote-type"
                  value={projectType}
                  onChange={(event) => setProjectType(event.target.value as QuoteProjectType)}
                >
                  {PROJECT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Quote date" htmlFor="quote-date">
                <Input
                  id="quote-date"
                  type="date"
                  value={quoteDate}
                  onChange={(event) => setQuoteDate(event.target.value)}
                />
              </Field>
              <Field label="Valid until" htmlFor="quote-valid">
                <Input
                  id="quote-valid"
                  type="date"
                  value={validUntil}
                  onChange={(event) => setValidUntil(event.target.value)}
                />
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Project / quote name" htmlFor="quote-title" requiredMark>
                <Input
                  id="quote-title"
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Smith Residence — Backyard Renovation"
                />
              </Field>
            </div>
          </Panel>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm font-bold">Service line items</strong>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => openAddLine('simple')}>
                    <Plus className="size-4" />
                    Add service
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => openAddLine('custom')}>
                    Custom line
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => openAddLine('stage')}>
                    Stage line
                  </Button>
                </div>
              </div>

              <DataTable
                columns={lineColumns}
                data={lines}
                getRowId={(line) => line.key}
                emptyMessage="No line items yet. Add a service, custom line, or stage line."
                onRowClick={(line) => openEditLine(line)}
              />
            </div>

            <Panel className="h-fit space-y-3 xl:sticky xl:top-24">
              <h3 className="text-base font-bold">Quote summary</h3>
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
                <div className="rounded-2xl bg-forest-50 px-3 py-2 dark:bg-forest-500/10">
                  <div className="flex justify-between gap-3">
                    <dt className="text-forest-700 dark:text-forest-300">Estimated margin</dt>
                    <dd className="font-bold text-forest-800 dark:text-forest-200">
                      {(totals?.averageMarginPercent ?? 0).toFixed(1)}%
                    </dd>
                  </div>
                </div>
                <Field label="Tax %" htmlFor="tax-percent">
                  <Input
                    id="tax-percent"
                    type="number"
                    min="0"
                    step="0.1"
                    value={taxPercent}
                    onChange={(event) => setTaxPercent(Number(event.target.value || 0))}
                  />
                </Field>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Tax</dt>
                  <dd className="font-semibold">{money(totals?.taxAmount ?? 0)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
                  <dt className="font-bold">Total</dt>
                  <dd className="font-extrabold">{money(totals?.grandTotal ?? 0)}</dd>
                </div>
              </dl>
              <Button
                type="button"
                className="w-full"
                disabled={saving || !quoteId}
                onClick={() => void downloadPdf()}
              >
                <FileDown className="size-4" />
                Generate Quote PDF
              </Button>
              <p className="text-xs text-muted">
                PDF shows service, scope and price only — never materials, vendors, cost or margin.
              </p>
            </Panel>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Notes" htmlFor="quote-notes">
              <Textarea
                id="quote-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
            <Field label="Terms & conditions" htmlFor="quote-terms">
              <Textarea
                id="quote-terms"
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
              />
            </Field>
          </div>
        </Stack>
      </form>

      <Modal
        open={lineModalOpen}
        onClose={closeLineModal}
        title={modalTitle}
        description="Fill in pricing details, then add the line to the quote table."
        size="lg"
        footer={
          <>
            <Button type="button" variant="ghost" onClick={closeLineModal}>
              Cancel
            </Button>
            <Button type="button" onClick={saveLineModal}>
              {editingKey ? 'Save changes' : 'Add to quote'}
            </Button>
          </>
        }
      >
        <Stack className="gap-4">
          {lineModalError ? <Alert variant="error">{lineModalError}</Alert> : null}

          <div className="flex flex-wrap gap-2">
            <Badge variant="forest">{lineKindLabel(draftLine.kind)}</Badge>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {(draftLine.kind === 'simple' || draftLine.kind === 'material') && (
              <Field label="Service" htmlFor="draft-service">
                <Select
                  id="draft-service"
                  value={draftLine.serviceId ?? ''}
                  onChange={(event) => onDraftServiceChange(event.target.value)}
                >
                  <option value="">Select service</option>
                  {services
                    .filter((service) =>
                      draftLine.kind === 'material'
                        ? service.pricingMode === 'material'
                        : service.pricingMode === 'simple' || service.pricingMode === 'stage',
                    )
                    .map((service) => (
                      <option key={service._id} value={service._id}>
                        {service.name}
                      </option>
                    ))}
                </Select>
              </Field>
            )}
            <Field label="Name" htmlFor="draft-name" requiredMark>
              <Input
                id="draft-name"
                required
                value={draftLine.name}
                onChange={(event) => patchDraft({ name: event.target.value })}
              />
            </Field>
            <Field label="Quantity" htmlFor="draft-qty">
              <Input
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
                id="draft-unit"
                value={draftLine.unit}
                onChange={(event) => patchDraft({ unit: event.target.value })}
              />
            </Field>
          </div>

          <Field label="Scope / description" htmlFor="draft-scope">
            <Input
              id="draft-scope"
              value={draftLine.description ?? ''}
              onChange={(event) => patchDraft({ description: event.target.value })}
              placeholder="What the client sees on the PDF"
            />
          </Field>

          {draftLine.kind === 'simple' || draftLine.kind === 'stage' || draftLine.kind === 'custom' ? (
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Unit / stage cost" htmlFor="draft-cost">
                <Input
                  id="draft-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draftLine.unitCost}
                  onChange={(event) => patchDraft({ unitCost: Number(event.target.value || 0) })}
                />
              </Field>
              <Field label="Unit / stage sell" htmlFor="draft-sell">
                <Input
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

          {draftLine.kind === 'material' ? (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Labour cost" htmlFor="draft-labour">
                  <Input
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
                <Field label="Margin %" htmlFor="draft-margin">
                  <Input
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
              </div>
              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full text-sm">
                  <thead className="bg-cream-100 text-left text-muted">
                    <tr>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2">Qty/unit</th>
                      <th className="px-3 py-2">Wastage %</th>
                      <th className="px-3 py-2">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draftLine.materials.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-3 text-muted">
                          Select a material service to load the recipe.
                        </td>
                      </tr>
                    ) : (
                      draftLine.materials.map((material, materialIndex) => (
                        <tr
                          key={`${material.materialName}-${materialIndex}`}
                          className="border-t border-line/70"
                        >
                          <td className="px-3 py-2">{material.materialName}</td>
                          <td className="px-3 py-2">
                            {material.qtyPerUnit} {material.materialUnit}
                          </td>
                          <td className="px-3 py-2">{material.wastagePercent ?? 0}</td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={material.rate}
                              onChange={(event) => {
                                const next = [...draftLine.materials]
                                next[materialIndex] = {
                                  ...material,
                                  rate: Number(event.target.value || 0),
                                }
                                patchDraft({ materials: next })
                              }}
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </Stack>
      </Modal>
    </>
  )
}
