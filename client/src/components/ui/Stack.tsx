import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function Stack({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex w-full min-w-0 flex-col gap-3.5', className)} {...props} />
}

export function Row({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2', className)} {...props} />
}

export function CardGrid({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4', className)}
      {...props}
    />
  )
}
