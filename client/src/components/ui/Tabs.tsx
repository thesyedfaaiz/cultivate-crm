import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
  count?: number
}

export function Tabs({
  items,
  value,
  onChange,
  className,
}: {
  items: TabItem[]
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap gap-1 border-b border-line', className)}>
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold transition',
              active ? 'text-gold-700' : 'text-muted hover:text-ink',
            )}
          >
            {item.icon}
            {item.label}
            {typeof item.count === 'number' ? (
              <span className="rounded-full bg-cream-200 px-1.5 py-0.5 text-[11px]">{item.count}</span>
            ) : null}
            {active ? (
              <span className="absolute right-3 bottom-0 left-3 h-[3px] rounded-full bg-gold-500" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}

export function SegmentedControl({
  items,
  value,
  onChange,
  className,
}: {
  items: Array<{ id: string; label: string }>
  value: string
  onChange: (id: string) => void
  className?: string
}) {
  return (
    <div
      className={cn(
        'inline-flex rounded-full border border-line bg-cream-100 p-1',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={cn(
              'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition',
              active
                ? 'bg-forest-700 text-white shadow-sm'
                : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
