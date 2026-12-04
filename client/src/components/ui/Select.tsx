import type { ReactNode, SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { controlMetrics, type ControlSize } from './controlSize'

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  leadingIcon?: ReactNode
  invalid?: boolean
  size?: ControlSize
}

export function Select({
  className,
  children,
  leadingIcon,
  invalid,
  size = 'md',
  ...props
}: SelectProps) {
  const metrics = controlMetrics[size]
  return (
    <div className={cn('relative w-full', className)}>
      {leadingIcon ? (
        <span
          className={cn(
            'pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80',
            metrics.iconLeft,
          )}
        >
          {leadingIcon}
        </span>
      ) : null}
      <select
        className={cn(
          'cultivate-field w-full cursor-pointer appearance-none accent-forest-600',
          metrics.frame,
          metrics.padX,
          metrics.padRight,
          leadingIcon && metrics.padLeft,
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className={cn(
          'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted',
          metrics.iconRight,
        )}
      />
    </div>
  )
}
