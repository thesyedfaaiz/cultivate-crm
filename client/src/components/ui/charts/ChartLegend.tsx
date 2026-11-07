import type { ReactNode } from 'react'
import { cn } from '../../../lib/cn'
import { toneColor, useChartTheme, type ChartTone } from './chartTheme'

export type ChartLegendItem = {
  id: string
  label: string
  value?: ReactNode
  tone?: ChartTone
  color?: string
}

export function ChartLegend({
  items,
  className,
  dense = false,
}: {
  items: ChartLegendItem[]
  className?: string
  dense?: boolean
}) {
  const theme = useChartTheme()

  return (
    <ul className={cn('space-y-2', className)}>
      {items.map((item) => (
        <li
          key={item.id}
          className={cn(
            'flex items-center justify-between gap-3 text-sm',
            dense ? 'py-0.5' : 'py-1',
          )}
        >
          <span className="inline-flex min-w-0 items-center gap-2 text-muted">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: toneColor(theme, item.tone, item.color) }}
              aria-hidden
            />
            <span className="truncate">{item.label}</span>
          </span>
          {item.value != null ? (
            <span className="shrink-0 font-semibold text-ink">{item.value}</span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
