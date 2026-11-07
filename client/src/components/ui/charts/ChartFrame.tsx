import type { ReactNode } from 'react'
import { cn } from '../../../lib/cn'
import { Card } from '../Card'

export function ChartFrame({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <Card className={cn('flex h-full flex-col overflow-hidden', className)}>
      {title || actions || description ? (
        <div className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
          <div className="min-w-0">
            {title ? <h3 className="text-base font-bold text-ink">{title}</h3> : null}
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </div>
      ) : null}
      <div className={cn('flex flex-1 flex-col p-5', bodyClassName)}>{children}</div>
    </Card>
  )
}
