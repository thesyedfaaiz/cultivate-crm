import type { InputHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const controlClass =
  'h-11 w-full rounded-[14px] border bg-cream-50 text-sm text-ink outline-none transition placeholder:text-muted/80 focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-black/25 dark:placeholder:text-muted'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  invalid?: boolean
}

export function Input({
  className,
  leadingIcon,
  trailingIcon,
  invalid,
  ...props
}: InputProps) {
  const invalidClass = invalid
    ? 'border-danger focus:border-danger focus:ring-danger/20'
    : 'border-line focus:border-forest-500 focus:ring-forest-500/15'

  if (!leadingIcon && !trailingIcon) {
    return (
      <input
        className={cn(controlClass, 'px-3.5', invalidClass, className)}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    )
  }

  return (
    <div className={cn('relative w-full', className)}>
      {leadingIcon ? (
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
          {leadingIcon}
        </span>
      ) : null}
      <input
        className={cn(
          controlClass,
          invalidClass,
          leadingIcon ? 'pl-10' : 'pl-3.5',
          trailingIcon ? 'pr-10' : 'pr-3.5',
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
      {trailingIcon ? (
        <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-muted">{trailingIcon}</span>
      ) : null}
    </div>
  )
}
