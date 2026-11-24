import type { ReactNode, SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  leadingIcon?: ReactNode
  invalid?: boolean
}

export function Select({ className, children, leadingIcon, invalid, ...props }: SelectProps) {
  return (
    <div className={cn('relative w-full', className)}>
      {leadingIcon ? (
        <span className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80">
          {leadingIcon}
        </span>
      ) : null}
      <select
        className={cn(
          'cultivate-field h-11 w-full cursor-pointer appearance-none rounded-[14px] pr-10 text-sm accent-forest-600',
          leadingIcon ? 'pl-10' : 'pl-3.5',
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted" />
    </div>
  )
}
