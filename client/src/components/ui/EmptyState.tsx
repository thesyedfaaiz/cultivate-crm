import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function EmptyState({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('px-7 py-12 text-center text-sm text-muted', className)}>{children}</div>
  )
}
