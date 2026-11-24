import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function EmptyState({
  icon,
  children,
  className,
}: {
  icon?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('px-7 py-12 text-center text-sm text-muted', className)}>
      {icon ? (
        <div className="mb-3 flex justify-center text-forest-700 dark:text-forest-300">{icon}</div>
      ) : null}
      {children}
    </div>
  )
}
