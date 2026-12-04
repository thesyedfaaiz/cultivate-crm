import type { ReactNode, TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'
import { controlMetrics, type ControlSize } from './controlSize'

export function Textarea({
  className,
  invalid,
  leadingIcon,
  size = 'md',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean
  leadingIcon?: ReactNode
  size?: ControlSize
}) {
  const metrics = controlMetrics[size]
  if (!leadingIcon) {
    return (
      <textarea
        className={cn('cultivate-field w-full resize-y', metrics.textarea, className)}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    )
  }

  return (
    <div className="relative w-full">
      <span
        className={cn(
          'pointer-events-none absolute z-10 text-forest-700/75 dark:text-forest-300/80',
          metrics.textareaIcon,
        )}
      >
        {leadingIcon}
      </span>
      <textarea
        className={cn(
          'cultivate-field w-full resize-y',
          metrics.textarea,
          metrics.padLeft,
          className,
        )}
        aria-invalid={invalid || props['aria-invalid']}
        {...props}
      />
    </div>
  )
}
