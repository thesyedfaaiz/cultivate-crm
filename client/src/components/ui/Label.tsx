import type { LabelHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  requiredMark?: boolean
  hint?: ReactNode
}

export function Label({ className, requiredMark, children, hint, ...props }: LabelProps) {
  return (
    <label className={cn('text-sm font-medium text-ink', className)} {...props}>
      <span className="inline-flex items-center gap-1">
        {children}
        {requiredMark ? <span className="text-danger">*</span> : null}
      </span>
      {hint ? <span className="mt-0.5 block text-xs font-normal text-muted">{hint}</span> : null}
    </label>
  )
}
