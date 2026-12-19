import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import type { TabCount } from '../../lib/tabCount'
import { DisabledHint } from './Tooltip'
import { Spinner } from './Spinner'

export type { TabCount } from '../../lib/tabCount'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
  count?: TabCount
}

function TabCountBadge({ count }: { count: TabCount }) {
  if (count === undefined) return null
  return (
    <span
      className={cn(
        'inline-flex min-h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-white/45 px-1.5 py-0.5 text-xs tabular-nums backdrop-blur-sm dark:bg-white/10',
        count === null && 'px-1',
      )}
      aria-busy={count === null}
      aria-label={count === null ? 'Loading count' : `${count} items`}
    >
      {count === null ? <Spinner className="size-2.5 border-[1.5px]" /> : count}
    </span>
  )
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
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const itemKey = items.map((item) => item.id).join('|')

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const active = el.querySelector<HTMLElement>('[data-tab-active="true"]')
    if (active) {
      const left = active.offsetLeft
      const right = left + active.offsetWidth
      const viewRight = el.scrollLeft + el.clientWidth
      if (left < el.scrollLeft || right > viewRight + 1) {
        const target = left - (el.clientWidth - active.offsetWidth) / 2
        const max = Math.max(0, el.scrollWidth - el.clientWidth)
        el.scrollTo({ left: Math.max(0, Math.min(max, target)) })
      }
    }
    const max = Math.max(0, el.scrollWidth - el.clientWidth)
    setEdges({
      left: el.scrollLeft > 8,
      right: max - el.scrollLeft > 8,
    })
  }, [value, itemKey])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    function updateEdges() {
      const scroller = scrollerRef.current
      if (!scroller) return
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
      setEdges({
        left: scroller.scrollLeft > 8,
        right: max - scroller.scrollLeft > 8,
      })
    }
    updateEdges()
    el.addEventListener('scroll', updateEdges, { passive: true })
    const observer = new ResizeObserver(updateEdges)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', updateEdges)
      observer.disconnect()
    }
  }, [itemKey])

  return (
    <div
      ref={scrollerRef}
      className={cn(
        'flex min-w-0 max-w-full gap-1 overflow-x-auto border-b border-line',
        edges.left && edges.right && 'cultivate-tabs-fade-both',
        edges.left && !edges.right && 'cultivate-tabs-fade-left',
        !edges.left && edges.right && 'cultivate-tabs-fade-right',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            type="button"
            data-tab-active={active ? 'true' : undefined}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap transition',
              active ? 'text-forest-700 dark:text-forest-300' : 'text-muted hover:text-ink',
            )}
          >
            {item.icon}
            {item.label}
            <TabCountBadge count={item.count} />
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
                ? 'gap-1.5 px-2.5 py-1 text-xs'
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
