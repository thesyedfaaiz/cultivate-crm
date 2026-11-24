import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Card } from './Card'
import { chartToneSoft, type ChartTone } from './charts/chartTheme'

export function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 'forest',
  className,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: ChartTone
  className?: string
}) {
  return (
    <Card className={cn('flex items-center gap-3.5 px-4 py-4', className)}>
      {icon ? (
        <div
          className={cn(
            'cultivate-icon-badge size-12 shrink-0 rounded-full border-[1.5px]',
            chartToneSoft[tone],
          )}
        >
          {icon}
        </div>
      ) : null}
      <div className="min-w-0">
        <div className="truncate text-2xl font-extrabold tracking-tight text-ink">{value}</div>
        <div className="text-sm font-medium text-ink">{label}</div>
        {hint ? <div className="mt-0.5 text-xs text-muted">{hint}</div> : null}
      </div>
    </Card>
  )
}

export function KpiGrid({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4',
        className,
      )}
      {...props}
    />
  )
}
