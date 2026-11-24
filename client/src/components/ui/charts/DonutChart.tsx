import type { ReactNode } from 'react'
import { useId } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { cn } from '../../../lib/cn'
import { ChartLegend, type ChartLegendItem } from './ChartLegend'
import { ChartTooltipContent } from './ChartTooltip'
import {
  formatChartNumber,
  toneColor,
  toneGradientStops,
  useChartTheme,
  type ChartTone,
} from './chartTheme'

export type DonutSlice = {
  id: string
  label: string
  value: number
  tone?: ChartTone
  color?: string
}

export function DonutChart({
  slices,
  centerLabel = 'Total',
  centerValue,
  size = 180,
  thickness = 32,
  className,
  showLegend = true,
  emptyMessage = 'No data yet',
}: {
  slices: DonutSlice[]
  centerLabel?: string
  centerValue?: ReactNode
  size?: number
  thickness?: number
  className?: string
  showLegend?: boolean
  emptyMessage?: string
}) {
  const theme = useChartTheme()
  const gradientPrefix = useId().replace(/:/g, '')
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.value), 0)
  const outerRadius = size / 2 - 4
  const innerRadius = Math.max(outerRadius - thickness, 18)

  const data = slices
    .filter((slice) => slice.value > 0)
    .map((slice) => {
      const stops = toneGradientStops(theme, slice.tone)
      return {
        id: slice.id,
        name: slice.label,
        value: slice.value,
        fill: `url(#${gradientPrefix}-${slice.id})`,
        from: slice.color ?? stops.from,
        to: slice.color ?? stops.to,
      }
    })

  const legendItems: ChartLegendItem[] = slices.map((slice) => {
    const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0
    return {
      id: slice.id,
      label: slice.label,
      tone: slice.tone,
      color: toneColor(theme, slice.tone, slice.color),
      value: `${formatChartNumber(slice.value)} · ${pct}%`,
    }
  })

  return (
    <div className={cn('flex flex-col gap-5 sm:flex-row sm:items-center', className)}>
      <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <defs>
              {data.map((entry) => (
                <linearGradient
                  key={entry.id}
                  id={`${gradientPrefix}-${entry.id}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={entry.from} />
                  <stop offset="100%" stopColor={entry.to} />
                </linearGradient>
              ))}
            </defs>
            <Pie
              data={
                data.length > 0
                  ? data
                  : [{ id: 'empty', name: 'Empty', value: 1, fill: theme.track }]
              }
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={data.length > 1 ? 2.5 : 0}
              cornerRadius={4}
              stroke="none"
              isAnimationActive
              startAngle={90}
              endAngle={-270}
            >
              {(data.length > 0
                ? data
                : [{ id: 'empty', name: 'Empty', value: 1, fill: theme.track }]
              ).map((entry) => (
                <Cell key={entry.id} fill={entry.fill} />
              ))}
            </Pie>
            {data.length > 0 ? (
              <Tooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => {
                      const pct = total > 0 ? Math.round((Number(value) / total) * 100) : 0
                      return `${formatChartNumber(Number(value))} · ${pct}%`
                    }}
                  />
                }
              />
            ) : null}
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {total === 0 ? (
            <span className="px-4 text-sm text-muted">{emptyMessage}</span>
          ) : (
            <>
              <span className="text-2xl font-extrabold tracking-tight text-ink">
                {centerValue ?? formatChartNumber(total)}
              </span>
              <span className="text-xs font-medium text-muted">{centerLabel}</span>
            </>
          )}
        </div>
      </div>
      {showLegend ? (
        <ChartLegend items={legendItems} className="min-w-0 sm:min-w-[10rem] sm:flex-1" />
      ) : null}
    </div>
  )
}
