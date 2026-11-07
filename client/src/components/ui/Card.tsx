import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[18px] border border-line/80 bg-cream-50 shadow-[0_10px_30px_rgba(21,47,18,0.08)]',
        className,
      )}
      {...props}
    />
  )
}

export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <Card className={cn('p-5', className)} {...props} />
}

export function SectionCard({
  title,
  description,
  icon,
  actions,
  children,
  className,
}: {
  title?: string
  description?: string
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-4">
          <div className="flex items-start gap-3">
            {icon ? (
              <div className="flex size-10 items-center justify-center rounded-full bg-forest-50 text-forest-700">
                {icon}
              </div>
            ) : null}
            <div>
              {title ? <h3 className="text-base font-bold text-ink">{title}</h3> : null}
              {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
            </div>
          </div>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </Card>
  )
}
