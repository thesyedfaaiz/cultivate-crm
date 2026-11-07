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
import { ChartTooltipContent } from './ChartTooltip'
import {
  chartTrack,
  formatChartNumber,
  toneColor,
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
        {emptyMessage}
      </div>
    )
  }

  const data = items.map((item) => ({
    id: item.id,
    name: item.label,
    value: item.value,
    fill: toneColor(theme, item.tone),
  }))

  return (
    <div className={cn('w-full', className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <RechartsBarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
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
          <Bar dataKey="value" name="Count" radius={[10, 10, 4, 4]} maxBarSize={42}>
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.fill} />
            ))}
          </Bar>
        </RechartsBarChart>
      </ResponsiveContainer>
    </div>
  )
}
