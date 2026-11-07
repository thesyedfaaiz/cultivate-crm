import { Cell, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer } from 'recharts'
import { cn } from '../../../lib/cn'
import { formatChartPercent, toneColor, useChartTheme, type ChartTone } from './chartTheme'

export function RadialProgress({
  value,
  label = 'Completion',
  tone = 'forest',
  size = 160,
  thickness = 14,
  empty = false,
  className,
}: {
  value: number
  label?: string
  tone?: ChartTone
  size?: number
  thickness?: number
  empty?: boolean
  className?: string
}) {
  const theme = useChartTheme()
  const pct = empty ? 0 : Math.max(0, Math.min(100, value))
  const fill = toneColor(theme, tone)
  const data = [{ name: label, value: pct, fill }]

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="72%"
            outerRadius="100%"
            barSize={thickness}
            data={data}
            startAngle={90}
            endAngle={-270}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar
              background={{ fill: theme.track }}
              dataKey="value"
              cornerRadius={999}
              isAnimationActive
            >
              <Cell fill={empty || pct === 0 ? 'transparent' : fill} />
            </RadialBar>
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-extrabold text-ink">{formatChartPercent(pct)}</span>
          <span className="mt-0.5 max-w-[7rem] text-xs text-muted">
            {empty ? 'No progress yet' : label}
          </span>
        </div>
      </div>
    </div>
  )
}
