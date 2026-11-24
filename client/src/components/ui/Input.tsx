import type { InputHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const controlClass = 'cultivate-field h-11 w-full rounded-[14px] text-sm'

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
  if (!leadingIcon && !trailingIcon) {
    return (
      <input
        className={cn(controlClass, 'px-3.5', className)}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    )
  }

  return (
    <div className={cn('relative w-full', className)}>
      {leadingIcon ? (
        <span className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80">
          {leadingIcon}
        </span>
      ) : null}
      <input
        className={cn(
          controlClass,
          leadingIcon ? 'pl-10' : 'pl-3.5',
          trailingIcon ? 'pr-10' : 'pr-3.5',
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
      {trailingIcon ? (
        <span className="absolute top-1/2 right-3.5 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80">
          {trailingIcon}
        </span>
      ) : null}
    </div>
  )
}
