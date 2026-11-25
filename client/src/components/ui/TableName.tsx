import { useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

/** One-line width shared by every description under a table name. */
const TRIM = 'w-72 max-w-full'

function clean(text?: string | null) {
  return text?.replace(/\s+/g, ' ').trim() ?? ''
}

/**
 * Description under a table name. Stays one fixed width. On hover the text
 * slides left inside that same width so the rest can be read.
 */
export function TrimmedDescription({
  text,
  className,
}: {
  text?: string | null
  className?: string
}) {
  const value = clean(text)
  const boxRef = useRef<HTMLDivElement>(null)
  const probeRef = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)

  if (!value) return null

  function play() {
    const box = boxRef.current
    const probe = probeRef.current
    if (!box || !probe) return
    const extra = probe.scrollWidth - box.clientWidth
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setShift(!reduce && extra > 4 ? extra : 0)
  }

  const seconds = Math.min(7, Math.max(1.6, shift / 48))

  return (
    <div
      ref={boxRef}
      className={cn('relative mt-0.5 overflow-hidden text-sm text-muted', TRIM, className)}
      onMouseEnter={play}
      onMouseLeave={() => setShift(0)}
    >
      <span
        ref={probeRef}
        className="pointer-events-none absolute top-0 left-0 w-max whitespace-nowrap opacity-0"
        aria-hidden
      >
        {value}
      </span>
      <span
        className={cn(
          'whitespace-nowrap',
          shift > 0 ? 'inline-block w-max cultivate-trim-scroll' : 'block truncate',
        )}
        style={
          shift > 0
            ? {
                animationDuration: `${seconds}s`,
                ['--trim-shift' as string]: `-${shift}px`,
              }
            : undefined
        }
      >
        {value}
      </span>
    </div>
  )
}

/** Name, optional badge, and the shared trimmed description line. */
export function TableName({
  name,
  description,
  addon,
  className,
}: {
  name: ReactNode
  description?: string | null
  addon?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', TRIM, className)}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <strong className="min-w-0 truncate text-ink">{name}</strong>
        {addon}
      </div>
      <TrimmedDescription text={description} className={className} />
    </div>
  )
}
