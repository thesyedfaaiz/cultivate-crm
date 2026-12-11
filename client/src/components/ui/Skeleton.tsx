import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Card } from './Card'
import { PageHeader, type BreadcrumbItem } from './PageHeader'
import { Stack } from './Stack'

/** Shimmer block. Size and radius come from className. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('cultivate-skeleton', className)} aria-hidden />
}

export function KpiCardSkeleton() {
  return (
    <Card className="flex items-center gap-3.5 px-4 py-4" aria-hidden>
      <Skeleton className="size-12 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-3.5 w-24" />
      </div>
    </Card>
  )
}

/** A few text lines while a list inside a panel is loading. */
export function ListSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy="true" aria-hidden>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className={index % 2 === 0 ? 'h-3 w-full' : 'h-3 w-4/5'} />
        </div>
      ))}
    </div>
  )
}

/** Matches a summary card: icon circle, label, then the number. */
export function StatSkeleton() {
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 dark:border-white/10 dark:bg-white/5"
      aria-hidden
    >
      <Skeleton className="size-11 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-8" />
      </div>
    </div>
  )
}

/** A panel-shaped placeholder for a form, chart, or detail card. */
export function PanelSkeleton({ lines = 5 }: { lines?: number }) {
  return (
    <Card className="space-y-3 p-5" aria-hidden>
      <Skeleton className="h-5 w-40" />
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cn('h-4', index % 3 === 2 ? 'w-2/3' : 'w-full')} />
      ))}
    </Card>
  )
}

function FieldSkeleton() {
  return (
    <div className="space-y-2" aria-hidden>
      <Skeleton className="h-3.5 w-20" />
      <Skeleton className="h-11 w-full rounded-[14px]" />
    </div>
  )
}

/**
 * Detail/form loading shell. Keep breadcrumbs, title, and description visible —
 * only the body that depends on the API is skeleton.
 */
export function RecordSkeleton({
  title,
  description,
  breadcrumbs,
  icon,
  layout = 'detail',
}: {
  title: string
  description?: string
  breadcrumbs?: BreadcrumbItem[]
  icon?: ReactNode
  /** detail = record page, form = builder/editor, document = PDF-style preview */
  layout?: 'detail' | 'form' | 'document'
}) {
  return (
    <Stack className="gap-5" aria-busy="true">
      <PageHeader
        breadcrumbs={breadcrumbs}
        icon={icon}
        title={title}
        description={description}
      />
      {layout === 'document' ? (
        <Card className="mx-auto min-h-[70vh] w-full max-w-[920px] overflow-hidden p-0" aria-hidden>
          <Skeleton className="min-h-[70vh] w-full rounded-none" />
        </Card>
      ) : layout === 'form' ? (
        <>
          <Card className="space-y-4 p-5" aria-hidden>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }, (_, index) => (
                <FieldSkeleton key={index} />
              ))}
            </div>
            <FieldSkeleton />
          </Card>
          <div className="grid w-full min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <PanelSkeleton lines={8} />
            <PanelSkeleton lines={6} />
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" aria-hidden>
            <Skeleton className="h-11 w-24 rounded-full" />
            <Skeleton className="h-11 w-28 rounded-full" />
            <Skeleton className="h-11 w-24 rounded-full" />
          </div>
          <PanelSkeleton lines={8} />
        </>
      )}
    </Stack>
  )
}
