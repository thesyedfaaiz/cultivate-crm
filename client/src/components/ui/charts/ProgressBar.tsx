import { cn } from '../../../lib/cn'
import { chartTrack, formatChartPercent, toneGradientStops, useChartTheme, type ChartTone } from './chartTheme'

export function ProgressBar({
  value,
  max = 100,
  tone = 'forest',
  showLabel = false,
  size = 'md',
  className,
  trackClassName,
  barClassName,
  empty = false,
}: {
  value: number
  max?: number
  tone?: ChartTone
  showLabel?: boolean
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
  trackClassName?: string
  barClassName?: string
  /** Forces an empty track (progress not tracked yet). */
  empty?: boolean
}) {
  const theme = useChartTheme()
  const stops = toneGradientStops(theme, tone)
  const safeMax = max > 0 ? max : 100
  const pct = empty ? 0 : Math.max(0, Math.min(100, (value / safeMax) * 100))

  const heights = {
    xs: 'h-1',
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-3.5',
  } as const

  return (
    <div className={cn('w-full', className)}>
      {showLabel ? (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">{empty ? 'No progress yet' : 'Progress'}</span>
          <span className="font-semibold text-ink">{formatChartPercent(pct)}</span>
        </div>
      ) : null}
      <div
        className={cn(
          'w-full overflow-hidden rounded-full',
          heights[size],
          chartTrack,
          trackClassName,
        )}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            empty || pct === 0 ? 'bg-transparent' : undefined,
            barClassName,
          )}
          style={{
            width: `${pct}%`,
            backgroundImage:
              empty || pct === 0
                ? undefined
                : `linear-gradient(90deg, ${stops.to} 0%, ${stops.from} 100%)`,
          }}
        />
      </div>
    </div>
  )
}
