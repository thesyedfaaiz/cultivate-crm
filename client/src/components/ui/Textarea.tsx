import type { ReactNode, TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function Textarea({
  className,
  invalid,
  leadingIcon,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean
  leadingIcon?: ReactNode
}) {
  if (!leadingIcon) {
    return (
      <textarea
        className={cn(
          'cultivate-field min-h-24 w-full resize-y rounded-[14px] px-3.5 py-3 text-sm',
          className,
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    )
  }

  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute top-3.5 left-3.5 z-10 text-forest-700/75 dark:text-forest-300/80">
        {leadingIcon}
      </span>
      <textarea
        className={cn(
          'cultivate-field min-h-24 w-full resize-y rounded-[14px] py-3 pr-3.5 pl-10 text-sm',
          className,
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    </div>
  )
}
