import { useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

function clean(text?: string | null) {
  return text?.replace(/\s+/g, ' ').trim() ?? ''
}

/**
 * One-line trimmed text. Width follows the parent (table cell / card).
 * On hover, overflow slides so the full value can be read.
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
      className={cn('relative mt-0.5 w-full min-w-0 overflow-hidden text-sm text-muted', className)}
      onMouseEnter={play}
      onMouseLeave={() => setShift(0)}
      title={value}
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

/** Name, optional badge, and a trimmed description that fills the cell. */
export function TableName({
  name,
  description,
  addon,
  className,
  dense = false,
}: {
  name: ReactNode
  description?: string | null
  addon?: ReactNode
  className?: string
  dense?: boolean
}) {
  const nameText = typeof name === 'string' || typeof name === 'number' ? String(name) : null

  return (
    <div className={cn('w-full min-w-0', className)}>
      <div className="flex min-w-0 items-center gap-2">
        {nameText !== null ? (
          <TrimmedDescription
            text={nameText}
            className={cn(
              'mt-0 flex-1 font-semibold text-ink',
              dense ? 'text-xs' : 'text-sm',
            )}
          />
        ) : (
          <strong
            className={cn(
              'min-w-0 truncate font-semibold text-ink',
              dense ? 'text-xs' : 'text-sm',
            )}
          >
            {name}
          </strong>
        )}
        {addon}
      </div>
      <TrimmedDescription text={description} className={dense ? 'text-xs' : undefined} />
    </div>
  )
}
