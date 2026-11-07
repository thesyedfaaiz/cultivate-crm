import type { ReactNode } from 'react'
import { cn } from '../../../lib/cn'
import { Card } from '../Card'
import { SparkBars } from './SparkBars'
import { chartToneSoft, type ChartTone } from './chartTheme'

export function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = 'forest',
  sparkValues,
  emptySpark = false,
  highlight = false,
  className,
  onClick,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: ChartTone
  sparkValues?: number[]
  emptySpark?: boolean
  highlight?: boolean
  className?: string
  onClick?: () => void
}) {
  const clickable = Boolean(onClick)

  return (
    <Card
      className={cn(
        'flex items-center gap-3.5 px-4 py-4',
        highlight &&
          'border-transparent bg-forest-700 text-white shadow-[0_12px_28px_rgba(21,47,18,0.22)]',
        clickable && 'cursor-pointer transition hover:border-gold-400/60',
        className,
      )}
      onClick={onClick}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onClick?.()
              }
            }
          : undefined
      }
    >
      {icon ? (
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-2xl',
            highlight ? 'bg-white/10 text-gold-300' : chartToneSoft[tone],
          )}
        >
          {icon}
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'truncate text-2xl font-extrabold tracking-tight',
            highlight ? 'text-white' : 'text-ink',
          )}
        >
          {value}
        </div>
        <div className={cn('text-sm font-medium', highlight ? 'text-white/80' : 'text-ink')}>
          {label}
        </div>
        {hint ? (
          <div className={cn('mt-0.5 text-xs', highlight ? 'text-white/65' : 'text-muted')}>
            {hint}
          </div>
        ) : null}
      </div>
      {sparkValues || emptySpark ? (
        <SparkBars
          values={sparkValues ?? []}
          tone={highlight ? 'gold' : tone}
          empty={emptySpark || !sparkValues?.length}
          className="shrink-0"
        />
      ) : null}
    </Card>
  )
}
