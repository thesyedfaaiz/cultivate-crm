import type { ReactNode } from 'react'
import { cn } from '../../../lib/cn'
import { useChartTheme } from './chartTheme'

type TooltipPayloadItem = {
  name?: string | number
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  formatter,
  className,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
  label?: ReactNode
  formatter?: (value: number | string, name: string) => ReactNode
  className?: string
}) {
  const theme = useChartTheme()

  if (!active || !payload?.length) return null

  return (
    <div
      className={cn(
        'min-w-[9rem] rounded-2xl border px-3 py-2.5 shadow-[0_12px_28px_rgba(21,47,18,0.14)]',
        className,
      )}
      style={{
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        color: theme.ink,
      }}
    >
      {label != null && label !== '' ? (
        <div className="mb-1.5 text-xs font-semibold" style={{ color: theme.muted }}>
          {label}
        </div>
      ) : null}
      <ul className="space-y-1.5">
        {payload.map((entry, index) => {
          const name = String(entry.name ?? entry.dataKey ?? '')
          const value = entry.value ?? ''
          return (
            <li key={`${name}-${index}`} className="flex items-center justify-between gap-4 text-sm">
              <span className="inline-flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? theme.tones.forest }}
                  aria-hidden
                />
                <span className="truncate" style={{ color: theme.muted }}>
                  {name}
                </span>
              </span>
              <span className="shrink-0 font-semibold" style={{ color: theme.ink }}>
                {formatter ? formatter(value, name) : value}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
