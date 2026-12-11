import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { DisabledHint } from './Tooltip'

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
    <div
      className={cn(
        'flex gap-1 overflow-x-auto border-b border-line',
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
              'relative inline-flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold transition',
              active ? 'text-forest-700 dark:text-forest-300' : 'text-muted hover:text-ink',
            )}
          >
            {item.icon}
            {item.label}
            {typeof item.count === 'number' ? (
              <span className="rounded-full bg-white/45 px-1.5 py-0.5 text-xs backdrop-blur-sm dark:bg-white/10">
                {item.count}
              </span>
            ) : null}
            {active ? (
              <span className="absolute right-3 bottom-0 left-3 h-[3px] rounded-full bg-brand" />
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
  size = 'md',
}: {
  items: Array<{ id: string; label: string; icon?: ReactNode; disabled?: boolean; disabledReason?: string }>
  value: string
  onChange: (id: string) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  const compact = size === 'sm'
  return (
    <div
      className={cn(
        'cultivate-glass-soft flex max-w-full rounded-full',
        compact ? 'inline-flex w-fit p-0.5' : 'w-full p-1 sm:inline-flex sm:w-auto',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        const button = (
          <button
            type="button"
            disabled={item.disabled}
            aria-disabled={item.disabled || undefined}
            onClick={() => {
              if (!item.disabled) onChange(item.id)
            }}
            className={cn(
              'inline-flex items-center justify-center rounded-full font-semibold transition',
              compact
                ? 'px-2.5 py-1 text-xs'
                : 'flex-1 gap-2 px-4 py-2 text-sm sm:flex-none',
              item.disabled
                ? 'cursor-not-allowed text-muted opacity-45'
                : 'cursor-pointer',
              !item.disabled &&
                (active
                  ? 'bg-brand text-white shadow-[0_1px_2px_rgba(16,24,40,0.08),0_4px_10px_rgba(0,100,28,0.28)]'
                  : 'text-muted hover:text-ink'),
            )}
          >
            {item.icon}
            {item.label}
          </button>
        )
        if (!item.disabled || !item.disabledReason) return <span key={item.id}>{button}</span>
        return (
          <DisabledHint key={item.id} reason={item.disabledReason}>
            {button}
          </DisabledHint>
        )
      })}
    </div>
  )
}
