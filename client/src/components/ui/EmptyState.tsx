import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

/**
 * The one empty state. A title plus a short line for panels that fill a
 * region. A single sentence for tables, charts, and small lists.
 * Show this only after loading has finished.
 */
export function EmptyState({
  icon,
  title,
  children,
  compact = false,
  className,
}: {
  icon?: ReactNode
  title?: string
  children?: ReactNode
  /** Less padding for a sentence inside a table, chart, or headed panel. */
  compact?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center text-sm text-muted',
        compact ? 'px-4 py-6' : 'px-7 py-12',
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-forest-500/10 text-forest-700 dark:text-forest-300">
          {icon}
        </div>
      ) : null}
      {title ? <p className="text-sm font-semibold text-ink">{title}</p> : null}
      {children ? (
        <div className={cn(title ? 'mt-1 max-w-[16rem] text-xs leading-5' : 'max-w-md')}>{children}</div>
      ) : null}
    </div>
  )
}
