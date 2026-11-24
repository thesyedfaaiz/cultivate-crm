import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('cultivate-glass rounded-[22px]', className)}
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
        <div className="flex items-start justify-between gap-3 border-b border-white/40 px-5 py-4 dark:border-white/10">
          <div className="flex items-start gap-3">
            {icon ? (
              <div className="flex size-10 items-center justify-center rounded-full bg-forest-500/10 text-forest-700 ring-1 ring-white/40 dark:bg-forest-500/20 dark:text-forest-300 dark:ring-white/10">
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
