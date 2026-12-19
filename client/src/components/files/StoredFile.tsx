import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { getErrorMessage } from '../../lib/api'
import { filesService } from '../../services'

export function StoredImage({
  fileId,
  alt,
  className,
}: {
  fileId: string
  alt: string
  className?: string
}) {
  return <StoredMedia fileId={fileId} alt={alt} className={className} />
}

/** Stage gallery media — images or short field videos. */
export function StoredMedia({
  fileId,
  alt,
  className,
  preview = false,
}: {
  fileId: string
  alt: string
  className?: string
  /** Thumbnail tile — no video controls (use with a click-to-expand viewer). */
  preview?: boolean
}) {
  const [src, setSrc] = useState('')
  const [kind, setKind] = useState<'image' | 'video'>('image')

  useEffect(() => {
    let objectUrl = ''
    let cancelled = false
    void filesService
      .open(fileId)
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
  }, [fileId])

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

export function StoredFileLink({ fileId, name }: { fileId: string; name: string }) {
  const [error, setError] = useState('')

  async function open() {
    setError('')
    try {
      const blob = await filesService.open(fileId)
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank', 'noopener')
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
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
        {name || 'Open'}
        <ExternalLink className="size-3.5" />
      </button>
      {error ? <span className="text-xs text-rose-700">{error}</span> : null}
    </span>
  )
}
