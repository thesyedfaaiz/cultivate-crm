import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Eye, Send, Shield } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  PageHeader,
  RecordSkeleton,
  Stack,
  crumb,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { quotesService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { QuoteRecord, QuoteStatus } from '../../types/quote'

function statusVariant(status: QuoteStatus) {
  if (status === 'sent' || status === 'accepted') return 'success' as const
  if (status === 'pending_approval') return 'warning' as const
  if (status === 'declined' || status === 'expired') return 'danger' as const
  if (status === 'approved') return 'forest' as const
  return 'muted' as const
}

export function QuotePreviewPage() {
  const { quoteId = '' } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canSend = hasPermission('quotes.send')

  const [quote, setQuote] = useState<QuoteRecord | null>(null)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [pdfLoading, setPdfLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pdfTick, setPdfTick] = useState(0)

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

  async function sendQuote() {
    if (!quoteId || !quote) return
    if (quote.status === 'accepted' || quote.status === 'declined') {
      setError('Accepted or declined quotes cannot be sent again.')
      return
    }
    if (quote.needsApproval && quote.status === 'pending_approval') {
      setError('Quote needs approval before sending.')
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
  const isLocked = quote.status === 'accepted' || quote.status === 'declined'
  const awaitingApproval = quote.needsApproval && quote.status === 'pending_approval'
  const canShowSend = canSend && !isLocked && !awaitingApproval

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
              <Button
                type="button"
                variant="secondary"
                disabled={sending || downloading || pdfLoading}
                onClick={() => void sendQuote()}
              >
                <Send className="size-4" />
                {sending
                  ? 'Sending…'
                  : quote.status === 'sent'
                    ? 'Resend to client'
                    : 'Send to client'}
              </Button>
            ) : null}
            <Button
              type="button"
              disabled={sending || downloading || pdfLoading}
              onClick={() => void downloadPdf()}
            >
              <Download className="size-4" />
              {downloading ? 'Downloading…' : 'Download PDF'}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={statusVariant(quote.status)}>{quote.status}</Badge>
        <Badge variant="gold" icon={<Shield className="size-3" />}>
          Client view — internal costs hidden
        </Badge>
      </div>

      {notice ? <Alert variant="success">{notice}</Alert> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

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
