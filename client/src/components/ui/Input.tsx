import type { InputHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { controlMetrics, type ControlSize } from './controlSize'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  invalid?: boolean
  size?: ControlSize
}

export function Input({
  className,
  leadingIcon,
  trailingIcon,
  invalid,
  size = 'md',
  ...props
}: InputProps) {
  const metrics = controlMetrics[size]
  const frame = cn('cultivate-field w-full', metrics.frame)

  if (!leadingIcon && !trailingIcon) {
    return (
      <input
        className={cn(frame, metrics.padX, className)}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    )
  }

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
      <input
        className={cn(
          frame,
          metrics.padX,
          leadingIcon && metrics.padLeft,
          trailingIcon && metrics.padRight,
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
      {trailingIcon ? (
        <span
          className={cn(
            'absolute top-1/2 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80',
            metrics.iconRight,
          )}
        >
          {trailingIcon}
        </span>
      ) : null}
    </div>
  )
}
