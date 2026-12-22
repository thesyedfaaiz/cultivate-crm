import { useEffect, useRef, useState } from 'react'
import { pdfDocumentOptions, pdfjs } from '../../lib/pdfjsConfig'
import { cn } from '../../lib/cn'

type PdfScrollViewerProps = {
  data: ArrayBuffer
  zoom: number | 'fit'
  className?: string
  name: string
}

export function PdfScrollViewer({ data, zoom, className, name }: PdfScrollViewerProps) {
  const shellRef = useRef<HTMLDivElement>(null)
  const pagesHostRef = useRef<HTMLDivElement>(null)
  const pdfRef = useRef<pdfjs.PDFDocumentProxy | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [layoutKey, setLayoutKey] = useState(0)
  const [docEpoch, setDocEpoch] = useState(0)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const shell = shellRef.current
    if (!shell) return
    const observer = new ResizeObserver(() => setLayoutKey((current) => current + 1))
    observer.observe(shell)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    setPageCount(0)

    void (async () => {
      try {
        const previous = pdfRef.current
        pdfRef.current = null
        if (previous) void previous.destroy()

        const task = pdfjs.getDocument(pdfDocumentOptions(data))
        const pdf = await task.promise
        if (cancelled) {
          void pdf.destroy()
          return
        }
        pdfRef.current = pdf
        setPageCount(pdf.numPages)
        setDocEpoch((current) => current + 1)
      } catch {
        if (!cancelled) {
          setFailed(true)
          setLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
      const previous = pdfRef.current
      pdfRef.current = null
      if (previous) void previous.destroy()
    }
  }, [data])

  useEffect(() => {
    const pdf = pdfRef.current
    const pagesHost = pagesHostRef.current
    const shell = shellRef.current
    if (!pdf || !pagesHost || !shell || failed) return

    let cancelled = false
    setLoading(true)
    pagesHost.replaceChildren()

    void (async () => {
      try {
        const containerWidth = Math.max(shell.clientWidth - 16, 240)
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
          if (pageNumber === 1 && !cancelled) setLoading(false)
        }

        if (!cancelled) setLoading(false)
      } catch {
        if (!cancelled) {
          setFailed(true)
          setLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
      pagesHost.replaceChildren()
    }
  }, [docEpoch, zoom, layoutKey, failed, name])

  if (failed) {
    return (
      <div className={cn(className, 'flex items-center justify-center')}>
        <p className="text-sm text-muted">This PDF could not be previewed.</p>
      </div>
    )
  }

  return (
    <div ref={shellRef} className={cn(className, 'relative')}>
      {loading ? (
        <div className="absolute inset-0 z-10 animate-pulse rounded-xl bg-cream-200 dark:bg-white/10" />
      ) : null}
      {pageCount > 1 ? (
        <p className="sticky top-0 z-[1] mb-2 rounded-md bg-cream-100/95 px-2 py-1 text-center text-xs text-muted backdrop-blur-sm dark:bg-[#141c18]/95">
          Scroll for all {pageCount} pages
        </p>
      ) : null}
      <div ref={pagesHostRef} data-pdf-pages className="space-y-0" />
    </div>
  )
}