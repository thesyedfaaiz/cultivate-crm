import { useEffect, useState } from 'react'
import { Download, ExternalLink } from 'lucide-react'
import { getErrorMessage } from '../../lib/api'
import { filesService } from '../../services'
import { api } from '../../lib/api'

async function openFile(fileId: string, portal: boolean) {
  if (!portal) return filesService.open(fileId)
  const { data } = await api.get<Blob>(`/portal/files/${fileId}`, { responseType: 'blob' })
  return data
}

export function StoredImage({
  fileId,
  alt,
  className,
  portal = false,
}: {
  fileId: string
  alt: string
  className?: string
  portal?: boolean
}) {
  return <StoredMedia fileId={fileId} alt={alt} className={className} portal={portal} />
}

/** Stage gallery media — images or short field videos. */
export function StoredMedia({
  fileId,
  alt,
  className,
  preview = false,
  portal = false,
}: {
  fileId: string
  alt: string
  className?: string
  /** Thumbnail tile — no video controls (use with a click-to-expand viewer). */
  preview?: boolean
  portal?: boolean
}) {
  const [src, setSrc] = useState('')
  const [kind, setKind] = useState<'image' | 'video'>('image')

  useEffect(() => {
    let objectUrl = ''
    let cancelled = false
    void openFile(fileId, portal)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setKind(blob.type.startsWith('video/') ? 'video' : 'image')
        setSrc(objectUrl)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileId, portal])

  if (!src) {
    return (
      <span
        className={`inline-block animate-pulse rounded-lg bg-cream-200 dark:bg-white/10 ${className ?? 'size-12'}`}
      />
    )
  }
  if (kind === 'video') {
    return (
      <video
        src={src}
        className={className}
        controls={!preview}
        muted={preview}
        playsInline
        preload="metadata"
        aria-label={alt}
      />
    )
  }
  return <img src={src} alt={alt} className={className} />
}

export function StoredFileLink({ fileId, name, portal = false, download = false, downloadName }: { fileId: string; name: string; portal?: boolean; download?: boolean; downloadName?: string }) {
  const [error, setError] = useState('')

  async function open() {
    setError('')
    try {
      const blob = await openFile(fileId, portal)
      const url = URL.createObjectURL(blob)
      if (download) {
        const link = document.createElement('a')
        link.href = url
        link.download = downloadName || name || 'download'
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
      } else {
        window.open(url, '_blank', 'noopener')
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className="inline-flex items-center gap-1 text-left text-forest-700 underline-offset-2 hover:underline dark:text-forest-300"
        onClick={() => void open()}
      >
        {name || (download ? 'Download' : 'Open')}
        {download ? <Download className="size-3.5" /> : <ExternalLink className="size-3.5" />}
      </button>
      {error ? <span className="text-xs text-rose-700">{error}</span> : null}
    </span>
  )
}
