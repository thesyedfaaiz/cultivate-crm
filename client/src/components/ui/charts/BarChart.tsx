import { useId } from 'react'
import {
  Bar,
  CartesianGrid,
  Cell,
  BarChart as RechartsBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cn } from '../../../lib/cn'
import { EmptyState } from '../EmptyState'
import { ChartTooltipContent } from './ChartTooltip'
import {
  chartTrack,
  formatChartNumber,
  toneGradientStops,
  useChartTheme,
  type ChartTone,
} from './chartTheme'

export type BarChartItem = {
  id: string
  label: string
  value: number
  tone?: ChartTone
}

export function BarChart({
  items,
  className,
  height = 180,
  emptyMessage = 'No data yet',
}: {
  items: BarChartItem[]
  className?: string
  height?: number
  emptyMessage?: string
}) {
  const theme = useChartTheme()
  const gradientPrefix = useId().replace(/:/g, '')
  const hasData = items.some((item) => item.value > 0)

  if (!items.length || !hasData) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-2xl text-sm text-muted',
          chartTrack,
          className,
        )}
        style={{ minHeight: height }}
      >
        <EmptyState compact className="h-full w-full bg-transparent px-4 py-4">
          {emptyMessage}
        </EmptyState>
      </div>
    )
  }

  const data = items.map((item) => {
    const tone = item.tone ?? 'forest'
    return {
      id: item.id,
      name: item.label,
      value: item.value,
      tone,
      fill: `url(#${gradientPrefix}-${tone})`,
    }
  })
  const tones = [...new Set(data.map((item) => item.tone))]

  return (
    <div className={cn('w-full', className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsBarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
          <defs>
            {tones.map((tone) => {
              const stops = toneGradientStops(theme, tone)
              return (
                <linearGradient key={tone} id={`${gradientPrefix}-${tone}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stops.from} />
                  <stop offset="100%" stopColor={stops.to} />
                </linearGradient>
              )
            })}
          </defs>
          <CartesianGrid stroke={theme.grid} strokeDasharray="3 6" vertical={false} />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            tick={{ fill: theme.axis, fontSize: 11, fontWeight: 500 }}
            interval={0}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={36}
            tick={{ fill: theme.axis, fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: theme.cream200, opacity: 0.55 }}
            content={<ChartTooltipContent formatter={(value) => formatChartNumber(Number(value))} />}
          />
          <Bar
            dataKey="value"
            name="Count"
            radius={[10, 10, 4, 4]}
            maxBarSize={36}
            stroke="none"
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
          </Bar>
        </RechartsBarChart>
      </ResponsiveContainer>
    </div>
  )
}
