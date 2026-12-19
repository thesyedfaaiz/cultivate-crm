import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Tooltip } from './Tooltip'

function clean(text?: string | null) {
  return text?.replace(/\s+/g, ' ').trim() ?? ''
}

/**
 * One-line trimmed text. Width follows the parent (table cell / card).
 * When the line is clipped, hover shows the full value in a portaled tooltip
 * (avoids marquee inside overflow-hidden table shells).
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
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return

    function measure() {
      if (!boxRef.current) return
      const el = boxRef.current
      setOverflows(el.scrollWidth > el.clientWidth + 1)
    }

    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(el)
    return () => observer?.disconnect()
  }, [value])

  if (!value) return null

  const line = (
    <div
      ref={boxRef}
      className={cn('mt-0.5 w-full min-w-0 truncate text-sm text-muted', className)}
    >
      {value}
    </div>
  )

  if (!overflows) return line

  return (
    <Tooltip content={value} label={value} className="block w-full min-w-0">
      {line}
    </Tooltip>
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