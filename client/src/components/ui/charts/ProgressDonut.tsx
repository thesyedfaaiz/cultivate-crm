import { useId } from 'react'
import { cn } from '../../../lib/cn'

/** Compact SVG donut for tables — percentage centered. */
export function ProgressDonut({
  value,
  empty = false,
  size = 42,
  stroke = 4,
  className,
}: {
  value: number
  empty?: boolean
  size?: number
  stroke?: number
  className?: string
}) {
  const pct = empty ? 0 : Math.max(0, Math.min(100, Math.round(value)))
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const dash = (pct / 100) * circumference
  const gradientId = `progress-donut-${useId().replace(/:/g, '')}`

  return (
    <span
      className={cn('relative grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${pct} percent`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7ef0a0" />
            <stop offset="100%" stopColor="#16803c" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-forest-700/20 dark:stroke-white/15"
        />
        {pct > 0 ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
          />
        ) : null}
      </svg>
      <span className="absolute text-[10px] font-bold tabular-nums leading-none text-ink">{pct}%</span>
    </span>
  )
}
