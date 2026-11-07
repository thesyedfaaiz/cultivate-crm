import { Bar, BarChart, Cell, ResponsiveContainer } from 'recharts'
import { cn } from '../../../lib/cn'
import { toneColor, useChartTheme, type ChartTone } from './chartTheme'

export function SparkBars({
  values,
  tone = 'forest',
  className,
  height = 28,
  empty = false,
}: {
  values: number[]
  tone?: ChartTone
  className?: string
  height?: number
  empty?: boolean
}) {
  const theme = useChartTheme()
  const series = empty || values.length === 0 ? Array.from({ length: 8 }, () => 0.18) : values
  const fill = toneColor(theme, tone)
  const data = series.map((value, index) => ({
    id: index,
    value: empty ? 0.18 : Math.max(0.12, value),
  }))

  return (
    <div className={cn('w-[52px]', className)} style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 0, right: 0, left: 0, bottom: 0 }} barCategoryGap={2}>
          <Bar dataKey="value" isAnimationActive={false} radius={[2, 2, 0, 0]}>
            {data.map((entry) => (
              <Cell
                key={entry.id}
                fill={fill}
                fillOpacity={empty ? 0.25 : 0.9}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
