import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const alertVariants = cva('flex items-start gap-2.5 rounded-[14px] px-3.5 py-3 text-sm', {
  variants: {
    variant: {
      error:
        'border border-red-200 bg-red-50 text-danger dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
      success:
        'border border-forest-200 bg-forest-50 text-forest-700 dark:border-forest-400/30 dark:bg-forest-500/10 dark:text-forest-300',
      info:
        'border border-forest-200/70 bg-forest-50/70 text-forest-800 dark:border-forest-400/25 dark:bg-forest-500/10 dark:text-forest-200',
      warning:
        'border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200',
    },
  },
  defaultVariants: {
    variant: 'info',
  },
})

const icons: Record<string, ReactNode> = {
  error: <AlertTriangle className="mt-0.5 size-4 shrink-0" />,
  success: <CheckCircle2 className="mt-0.5 size-4 shrink-0" />,
  info: <Info className="mt-0.5 size-4 shrink-0" />,
  warning: <AlertTriangle className="mt-0.5 size-4 shrink-0" />,
}

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant = 'info', children, ...props }: AlertProps) {
  return (
    <div className={cn(alertVariants({ variant }), className)} role="status" {...props}>
      {icons[variant ?? 'info']}
      <div>{children}</div>
    </div>
  )
}
