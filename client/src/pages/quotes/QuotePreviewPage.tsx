import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Eye, FileSignature, Send, Shield } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DisabledHint,
  PageHeader,
  RecordSkeleton,
  Stack,
  crumb,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { quoteContractReasons, quoteSendReasons, uniqueReasons } from '../../lib/quoteSend'
import { collectPages } from '../../services/pagination'
import { catalogService, contractsService, quotesService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import { quoteStatusLabel, quoteStatusVariant, type QuoteRecord } from '../../types/quote'

function previewClient(quote: QuoteRecord) {
  return typeof quote.clientId === 'string' ? undefined : quote.clientId
}

function previewSendInput(quote: QuoteRecord, designServiceIds: Set<string> | null) {
  const client = previewClient(quote)
  return {
    ready: Boolean(quote.title?.trim() && quote.lines.length > 0 && quote.locationId && client),
    hasClient: Boolean(client?._id || quote.clientId),
    hasEmail: Boolean(client?.email?.trim()),
    clientName: client?.name,
    designAvailable: quote.designAvailable,
    hasDesignLine: quote.lines.some(
      (line) => Boolean(line.serviceId) && Boolean(designServiceIds?.has(line.serviceId!)),
    ),
    locked: quote.status === 'accepted' || quote.status === 'declined',
    awaitingApproval: Boolean(quote.needsApproval && quote.status === 'pending_approval'),
  }
}

export function QuotePreviewPage() {
  const { quoteId = '' } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canSend = hasPermission('quotes.send')
  const canManageContracts = hasPermission('contracts.manage')

  const [quote, setQuote] = useState<QuoteRecord | null>(null)
  const [linkedContractId, setLinkedContractId] = useState<string | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [pdfLoading, setPdfLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [proceeding, setProceeding] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfTick, setPdfTick] = useState(0)
  const [designServiceIds, setDesignServiceIds] = useState<Set<string> | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!quoteId) {
        setError('Quote not found.')
        setLoading(false)
        return
      }
      setLoading(true)
      setError('')
      try {
        const nextQuote = await quotesService.get(quoteId)
        if (cancelled) return
        setQuote(nextQuote)
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [quoteId])

  useEffect(() => {
    if (!quoteId || !canManageContracts) {
      setLinkedContractId(null)
      return
    }
    let cancelled = false
    void contractsService
      .list({ quoteId, page: 1, pageSize: 1 })
      .then((linked) => {
        if (!cancelled) setLinkedContractId(linked.items[0]?._id ?? null)
      })
      .catch(() => {
        if (!cancelled) setLinkedContractId(null)
      })
    return () => {
      cancelled = true
    }
  }, [quoteId, canManageContracts])

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    async function loadPdf() {
      if (!quoteId || !quote) {
        setPdfLoading(false)
        return
      }
      setPdfLoading(true)
      try {
        const file = await quotesService.downloadPdf(quoteId)
        if (cancelled) return
        objectUrl = URL.createObjectURL(file)
        setPdfUrl(objectUrl)
      } catch (err) {
        if (!cancelled) {
          setPdfUrl(null)
          setError(getErrorMessage(err))
        }
      } finally {
        if (!cancelled) setPdfLoading(false)
      }
    }
    void loadPdf()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [quoteId, quote?._id, pdfTick])

  useEffect(() => {
    if (quote?.designAvailable !== false) {
      setDesignServiceIds(null)
      return
    }
    let cancelled = false
    void collectPages((paging) => catalogService.listServices(paging))
      .then((services) => {
        if (cancelled) return
        setDesignServiceIds(new Set(services.filter((service) => service.isDesign).map((service) => service._id)))
      })
      .catch(() => {
        if (!cancelled) setDesignServiceIds(new Set())
      })
    return () => {
      cancelled = true
    }
  }, [quote?._id, quote?.designAvailable])

  async function downloadPdf() {
    if (!quoteId || !quote) return
    setDownloading(true)
    setError('')
    try {
      const file = await quotesService.downloadPdf(quoteId)
      const url = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${quote.quoteNumber}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDownloading(false)
    }
  }

  async function proceedToContract() {
    if (!quote) return
    if (linkedContractId) {
      navigate(`/app/contracts/${linkedContractId}`)
      return
    }
    if (quote.designAvailable === false && designServiceIds === null) {
      setError('Checking the design service on this quote.')
      return
    }
    const blocked = quoteContractReasons({
      ...previewSendInput(quote, designServiceIds),
      status: quote.status,
      needsApproval: quote.needsApproval,
    })
    if (blocked.length) {
      setError(blocked.join(' '))
      return
    }
    setProceeding(true)
    setError('')
    setNotice('')
    try {
      const created = await contractsService.createFromQuote({
        quoteId: quote._id,
        title: quote.title,
        status: 'draft',
      })
      navigate(`/app/contracts/${created._id}`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setProceeding(false)
    }
  }

  async function sendQuote() {
    if (!quoteId || !quote) return
    const blocked = quoteSendReasons(previewSendInput(quote, designServiceIds))
    if (blocked.length) {
      setError(blocked.join(' '))
      return
    }
    setSending(true)
    setError('')
    setNotice('')
    try {
      const sent = await quotesService.send(quoteId)
      setQuote(sent.quote)
      setPdfTick((value) => value + 1)
      setNotice(
        sent.email.delivery === 'smtp'
          ? `Quote emailed to ${sent.email.to}.`
          : `Quote marked sent. Email to ${sent.email.to} was written to the server log. Set SMTP_USER / SMTP_PASS (cPanel mailbox or Gmail app password) on the server to deliver for real.`,
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <RecordSkeleton
        layout="document"
        breadcrumbs={[crumb.crm, crumb.quotes, crumb.here('Preview')]}
        icon={<Eye className="size-5" />}
        title="Quote Preview"
        description="Exact client PDF — same file that is downloaded and emailed."
      />
    )
  }

  if (!quote) {
    return (
      <Stack className="gap-5">
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.quotes, crumb.here('Preview')]}
          icon={<Eye className="size-5" />}
          title="Quote Preview"
          description="Exact client PDF — same file that is downloaded and emailed."
          actions={
            <Button type="button" variant="outline" onClick={() => navigate('/app/quotes')}>
              <ArrowLeft className="size-4" />
              Back to quotes
            </Button>
          }
        />
        <Alert variant="error">{error || 'Quote not found.'}</Alert>
      </Stack>
    )
  }

  const builderPath = `/app/quotes/${quote._id}`
  const canShowSend = canSend
  const canShowProceed =
    canManageContracts && quote.status !== 'declined' && quote.status !== 'expired'
  const designCheckPending = quote.designAvailable === false && designServiceIds === null
  const previewRules = previewSendInput(quote, designServiceIds)
  const sendReasons = designCheckPending ? [] : quoteSendReasons(previewRules)
  const sendReason = designCheckPending
    ? 'Checking the design service on this quote.'
    : sendReasons.length
      ? sendReasons.join(' ')
      : null
  const contractReasons = designCheckPending
    ? []
    : quoteContractReasons({
        ready: previewRules.ready,
        designAvailable: previewRules.designAvailable,
        hasDesignLine: previewRules.hasDesignLine,
        status: quote.status,
        needsApproval: quote.needsApproval,
      })
  const contractReason = linkedContractId
    ? null
    : designCheckPending
      ? 'Checking the design service on this quote.'
      : contractReasons.length
        ? contractReasons.join(' ')
        : null
  const actionNotes = uniqueReasons(
    designCheckPending ? 'Checking the design service on this quote.' : null,
    ...sendReasons,
    ...(linkedContractId ? [] : contractReasons),
  )
  const sendBusy = sending || proceeding || downloading || pdfLoading
  const downloadReason = pdfLoading ? 'The client PDF is still loading.' : null

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[
          crumb.crm,
          crumb.quotes,
          { label: quote.quoteNumber, href: builderPath },
          crumb.here('Preview'),
        ]}
        icon={<Eye className="size-5" />}
        title="Quote Preview"
        description="Exact client PDF — same file that is downloaded and emailed."
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => navigate(builderPath)}>
              <ArrowLeft className="size-4" />
              Back to quote
            </Button>
            {canShowSend ? (
              <DisabledHint reason={sendBusy ? null : sendReason}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={sendBusy || designCheckPending || Boolean(sendReason)}
                  onClick={() => void sendQuote()}
                >
                  <Send className="size-4" />
                  {sending
                    ? 'Sending…'
                    : quote.status === 'sent'
                      ? 'Resend to client'
                      : 'Send to client'}
                </Button>
              </DisabledHint>
            ) : null}
            {canShowProceed ? (
              <DisabledHint reason={sending || proceeding || downloading ? null : contractReason}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={
                    sending ||
                    proceeding ||
                    downloading ||
                    (!linkedContractId && (designCheckPending || Boolean(contractReason)))
                  }
                  onClick={() => void proceedToContract()}
                >
                  <FileSignature className="size-4" />
                  {proceeding
                    ? 'Proceeding…'
                    : linkedContractId
                      ? 'View contract'
                      : 'Proceed to contract'}
                </Button>
              </DisabledHint>
            ) : null}
            <DisabledHint reason={sending || proceeding || downloading ? null : downloadReason}>
              <Button
                type="button"
                disabled={sending || downloading || pdfLoading}
                onClick={() => void downloadPdf()}
              >
                <Download className="size-4" />
                {downloading ? 'Downloading…' : 'Download PDF'}
              </Button>
            </DisabledHint>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={quoteStatusVariant(quote.status)}>{quoteStatusLabel(quote.status)}</Badge>
        <Badge variant="gold" icon={<Shield className="size-3" />}>
          Client view — internal costs hidden
        </Badge>
      </div>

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

      <div className="mx-auto w-full max-w-[920px] overflow-hidden rounded-2xl border border-forest-700/10 bg-cream-100 shadow-[0_18px_50px_rgba(18,39,16,0.12)] dark:border-white/10 dark:bg-cream-200">
        {pdfLoading ? (
          <div className="min-h-[70vh] w-full" aria-busy="true" aria-label="Loading quotation PDF">
            <div className="cultivate-skeleton min-h-[70vh] w-full" />
          </div>
        ) : pdfUrl ? (
          <iframe
            title={`Quote ${quote.quoteNumber} PDF`}
            src={pdfUrl}
            className="block h-[min(82vh,1100px)] w-full bg-white"
          />
        ) : (
          <div className="p-8">
            <Alert variant="error">The quotation PDF could not be loaded.</Alert>
          </div>
        )}
      </div>
    </Stack>
  )
}
