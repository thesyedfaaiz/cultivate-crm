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
        <span className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-muted">
          {leadingIcon}
        </span>
      ) : null}
      <select
        className={cn(
          'h-11 w-full cursor-pointer appearance-none rounded-[14px] border bg-cream-50 pr-10 text-sm text-ink outline-none transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-black/25',
          invalid
            ? 'border-danger focus:border-danger focus:ring-danger/20'
            : 'border-line focus:border-forest-500 focus:ring-forest-500/15',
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
