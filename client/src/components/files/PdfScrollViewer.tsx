import { useEffect, useRef, useState } from 'react'
import { pdfDocumentOptions, pdfjs } from '../../lib/pdfjsConfig'
import { cloneArrayBuffer } from '../../lib/pdfSniff'
import { cn } from '../../lib/cn'

export type PdfRenderMode = 'canvas' | 'iframe'

type PdfScrollViewerProps = {
  data: ArrayBuffer
  zoom: number | 'fit'
  className?: string
  name: string
  onRenderModeChange?: (mode: PdfRenderMode) => void
}

function PdfIframeFallback({
  data,
  name,
  zoom,
  className,
}: {
  data: ArrayBuffer
  name: string
  zoom: number | 'fit'
  className?: string
}) {
  const urlRef = useRef<string | null>(null)
  const [, setUrlReady] = useState(0)
  const zoomFactor = zoom === 'fit' ? 1 : zoom

  useEffect(() => {
    const blob = new Blob([data.slice(0)], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    urlRef.current = url
    setUrlReady((n) => n + 1)
    return () => {
      URL.revokeObjectURL(url)
      urlRef.current = null
    }
  }, [data])

  const src = urlRef.current
  if (!src) {
    return (
      <div className={cn(className, 'min-h-0 flex-1 animate-pulse rounded-xl bg-cream-200 dark:bg-white/10')} />
    )
  }

  const iframeHeight = zoom === 'fit' ? 'min(100%, 72vh)' : `${zoomFactor * 72}vh`

  return (
    <div className={cn(className, 'min-h-0 w-full flex-1 overflow-auto px-1 py-1')}>
      <div
        className="mx-auto origin-top"
        style={
          zoom === 'fit'
            ? { width: '100%' }
            : {
                width: `${zoomFactor * 100}%`,
                minWidth: '100%',
              }
        }
      >
        <iframe
          title={name}
          src={`${src}#toolbar=0&navpanes=0&view=FitH`}
          className="block w-full border-0 bg-white"
          style={{ height: iframeHeight, minHeight: '24rem' }}
        />
      </div>
    </div>
  )
}

const PDF_LOAD_TIMEOUT_MS = 25_000
const LAYOUT_WIDTH_EPSILON = 4

export function PdfScrollViewer({
  data,
  zoom,
  className,
  name,
  onRenderModeChange,
}: PdfScrollViewerProps) {
  const shellRef = useRef<HTMLDivElement>(null)
  const pagesHostRef = useRef<HTMLDivElement>(null)
  const pdfRef = useRef<pdfjs.PDFDocumentProxy | null>(null)
  const fileBytesRef = useRef(cloneArrayBuffer(data))
  const onModeRef = useRef(onRenderModeChange)
  const lastLayoutWidthRef = useRef(0)
  const [layoutWidth, setLayoutWidth] = useState(0)
  const [docEpoch, setDocEpoch] = useState(0)
  const [useIframeFallback, setUseIframeFallback] = useState(false)
  const [docLoading, setDocLoading] = useState(true)
  const [painting, setPainting] = useState(false)
  const [firstPaintDone, setFirstPaintDone] = useState(false)

  useEffect(() => {
    onModeRef.current = onRenderModeChange
  }, [onRenderModeChange])

  useEffect(() => {
    fileBytesRef.current = cloneArrayBuffer(data)
    setFirstPaintDone(false)
    setUseIframeFallback(false)
    onModeRef.current?.('canvas')
  }, [data])

  useEffect(() => {
    onModeRef.current?.(useIframeFallback ? 'iframe' : 'canvas')
  }, [useIframeFallback])

  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = Math.max(shell.clientWidth - 16, 240)
        const previous = lastLayoutWidthRef.current
        if (previous === 0 || Math.abs(width - previous) >= LAYOUT_WIDTH_EPSILON) {
          lastLayoutWidthRef.current = width
          setLayoutWidth(width)
        }
      })
    })
    observer.observe(shell)
    const initial = Math.max(shell.clientWidth - 16, 240)
    lastLayoutWidthRef.current = initial
    setLayoutWidth(initial)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (useIframeFallback) return

    let cancelled = false
    setDocLoading(true)

    void (async () => {
      try {
        const previous = pdfRef.current
        pdfRef.current = null
        if (previous) void previous.destroy()

        const task = pdfjs.getDocument(pdfDocumentOptions(fileBytesRef.current))
        let loadTimeoutId = 0
        const pdf = await Promise.race([
          task.promise,
          new Promise<never>((_, reject) => {
            loadTimeoutId = window.setTimeout(
              () => reject(new Error('PDF load timed out')),
              PDF_LOAD_TIMEOUT_MS,
            )
          }),
        ]).finally(() => window.clearTimeout(loadTimeoutId))
        if (cancelled) {
          void pdf.destroy()
          return
        }
        pdfRef.current = pdf
        setDocEpoch((current) => current + 1)
        setDocLoading(false)
      } catch {
        if (!cancelled) {
          setUseIframeFallback(true)
          setDocLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
      const previous = pdfRef.current
      pdfRef.current = null
      if (previous) void previous.destroy()
    }
  }, [data, useIframeFallback])

  useEffect(() => {
    if (useIframeFallback) return
    const pdf = pdfRef.current
    const pagesHost = pagesHostRef.current
    if (!pdf || !pagesHost || layoutWidth <= 0) return

    let cancelled = false
    setPainting(true)
    pagesHost.replaceChildren()

    void (async () => {
      try {
        const containerWidth = layoutWidth
        const zoomFactor = zoom === 'fit' ? 1 : zoom

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) break
          const page = await pdf.getPage(pageNumber)
          if (cancelled) break

          const baseViewport = page.getViewport({ scale: 1 })
          const scale = (containerWidth / baseViewport.width) * zoomFactor
          const viewport = page.getViewport({ scale })

          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          canvas.className = 'mx-auto block max-w-full rounded-lg bg-white shadow-sm'
          canvas.setAttribute('role', 'img')
          canvas.setAttribute('aria-label', `${name} — page ${pageNumber} of ${pdf.numPages}`)

          const context = canvas.getContext('2d')
          if (!context) continue

          const wrap = document.createElement('div')
          wrap.className = 'flex justify-center py-2 first:pt-0 last:pb-4'
          wrap.append(canvas)
          pagesHost.append(wrap)

          await page.render({ canvasContext: context, viewport }).promise
          if (pageNumber === 1 && !cancelled) setFirstPaintDone(true)
        }

        if (!cancelled) setPainting(false)
      } catch {
        if (!cancelled) {
          setUseIframeFallback(true)
          setPainting(false)
        }
      }
    })()

    return () => {
      cancelled = true
      pagesHost.replaceChildren()
    }
  }, [docEpoch, zoom, layoutWidth, name, useIframeFallback])

  const showBlockingLoader = docLoading || (painting && !firstPaintDone)

  if (useIframeFallback) {
    return (
      <div className={cn(className, 'flex min-h-0 flex-1 flex-col overflow-hidden')}>
        <PdfIframeFallback
          data={fileBytesRef.current}
          name={name}
          zoom={zoom}
          className="min-h-0 flex-1"
        />
      </div>
    )
  }

  return (
    <div ref={shellRef} className={cn(className, 'relative min-h-[12rem]')}>
      {showBlockingLoader ? (
        <div className="absolute inset-0 z-10 animate-pulse rounded-xl bg-cream-200 dark:bg-white/10" />
      ) : null}
      <div ref={pagesHostRef} data-pdf-pages className="space-y-0" />
    </div>
  )
}