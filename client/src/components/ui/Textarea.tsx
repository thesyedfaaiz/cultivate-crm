import type { TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean
}

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(
        'min-h-24 w-full resize-y rounded-[14px] border bg-cream-50 px-3.5 py-3 text-sm text-ink outline-none transition placeholder:text-muted/80 focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-black/25 dark:placeholder:text-muted',
        invalid
          ? 'border-danger focus:border-danger focus:ring-danger/20'
          : 'border-line focus:border-forest-500 focus:ring-forest-500/15',
        className,
      )}
      aria-invalid={invalid || props['aria-invalid']}
      {...props}
    />
  )
}
