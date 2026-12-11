import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { cn } from '../../../lib/cn'
import { EmptyState } from '../EmptyState'
import { ChartTooltipContent } from './ChartTooltip'
import {
  formatChartPercent,
  toneColor,
  useChartTheme,
  type ChartTone,
} from './chartTheme'

export type HorizontalBarItem = {
  id: string
  label: string
  value: number
  max?: number
  tone?: ChartTone
  empty?: boolean
}

export function HorizontalBarList({
  items,
  className,
  empty = false,
  height,
}: {
  items: HorizontalBarItem[]
  className?: string
  empty?: boolean
  height?: number
}) {
  const theme = useChartTheme()
  const chartHeight = height ?? Math.max(120, items.length * 44)

  if (items.length === 0) {
    return (
      <EmptyState compact className={cn('px-0 py-4', className)}>
        No data yet
      </EmptyState>
    )
  }

  const data = items.map((item) => {
    const max = item.max ?? 100
    const pct = empty || item.empty ? 0 : Math.max(0, Math.min(100, (item.value / max) * 100))
    return {
      id: item.id,
      name: item.label,
      value: pct,
      fill: toneColor(theme, item.tone),
    }
  })

  return (
    <div className={cn('w-full', className)} style={{ height: chartHeight }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          layout="vertical"
          data={data}
          margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
          barCategoryGap="28%"
        >
          <CartesianGrid stroke={theme.grid} strokeDasharray="3 6" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tickFormatter={(value) => `${value}%`}
            tickLine={false}
            axisLine={false}
            tick={{ fill: theme.axis, fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={88}
            tickLine={false}
            axisLine={false}
            tick={{ fill: theme.ink, fontSize: 12, fontWeight: 500 }}
          />
          <Tooltip
            cursor={{ fill: theme.cream200, opacity: 0.55 }}
            content={
              <ChartTooltipContent
                formatter={(value) => formatChartPercent(Number(value))}
              />
            }
          />
          <Bar dataKey="value" name="Progress" radius={[0, 999, 999, 0]} background={{ fill: theme.track }}>
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
