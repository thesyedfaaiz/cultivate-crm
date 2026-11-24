import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { KpiCard, KpiGrid } from './KpiCard'
import { KpiCardSkeleton } from './Skeleton'
import type { ChartTone } from './charts/chartTheme'

export { RecordSkeleton } from './Skeleton'

export type PageKpiItem = {
  id: string
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  tone?: ChartTone
}

/** Shared KPI strip for list/directory pages — place under PageHeader. */
function gridClass(count: number, className?: string) {
  return cn(
    count === 2 && 'xl:grid-cols-2',
    count === 3 && 'xl:grid-cols-3',
    count >= 4 && 'xl:grid-cols-4',
    className,
  )
}

export function PageKpis({
  items,
  loading = false,
  className,
}: {
  items: PageKpiItem[]
  /** First load only. A later refresh keeps the numbers that are already on screen. */
  loading?: boolean
  className?: string
}) {
  const count = items.length || 4
  if (loading) {
    return (
      <KpiGrid className={gridClass(count, className)} aria-busy="true">
        {Array.from({ length: count }, (_, index) => (
          <KpiCardSkeleton key={index} />
        ))}
      </KpiGrid>
    )
  }

  if (items.length === 0) return null

  return (
    <KpiGrid className={gridClass(items.length, cn('cultivate-reveal', className))}>
      {items.map((item) => (
        <KpiCard
          key={item.id}
          label={item.label}
          value={item.value}
          hint={item.hint}
          icon={item.icon}
          tone={item.tone}
        />
      ))}
    </KpiGrid>
  )
}

