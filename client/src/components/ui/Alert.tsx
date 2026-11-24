import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const alertVariants = cva(
  'flex items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-sm backdrop-blur-md',
  {
    variants: {
      variant: {
        error:
          'border border-red-300/45 bg-red-50/70 text-danger dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
        success:
          'border border-forest-300/45 bg-forest-50/70 text-forest-700 dark:border-forest-400/30 dark:bg-forest-500/10 dark:text-forest-300',
        info:
          'border border-white/50 bg-white/45 text-forest-800 dark:border-white/10 dark:bg-white/5 dark:text-forest-200',
        warning:
          'border border-amber-300/45 bg-amber-50/70 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200',
      },
    },
    defaultVariants: {
      variant: 'info',
    },
  },
)

const icons: Record<string, ReactNode> = {
  error: <AlertTriangle className="mt-0.5 size-4 shrink-0" />,
  success: <CheckCircle2 className="mt-0.5 size-4 shrink-0" />,
  info: <Info className="mt-0.5 size-4 shrink-0" />,
  warning: <AlertTriangle className="mt-0.5 size-4 shrink-0" />,
}

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  icon?: ReactNode
}

export function Alert({ className, variant = 'info', icon, children, ...props }: AlertProps) {
  return (
    <div
      className={cn(alertVariants({ variant }), 'w-full min-w-0', className)}
      role="status"
      {...props}
    >
      {icon ?? icons[variant ?? 'info']}
      <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
    </div>
  )
}
