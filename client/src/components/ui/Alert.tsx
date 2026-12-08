import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'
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
          'border border-line bg-cream-100 text-forest-800 dark:border-white/15 dark:bg-white/5 dark:text-forest-200',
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
  error: <AlertTriangle className="size-4 shrink-0" />,
  success: <CheckCircle2 className="size-4 shrink-0" />,
  info: <Info className="size-4 shrink-0" />,
  warning: <AlertTriangle className="size-4 shrink-0" />,
}

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  icon?: ReactNode
  /**
   * Shows the close button and clears the banner. The parent drops the message
   * so a later render does not put the same banner back.
   */
  onClose?: () => void
  /** Standing copy that is still true. No close button, and no auto-dismiss. */
  persistent?: boolean
  /**
   * Milliseconds before onClose runs. Omit it and the banner stays until the
   * user closes it or the parent clears it.
   */
  dismissAfter?: number
}

export function Alert({
  className,
  variant = 'info',
  icon,
  onClose,
  persistent = false,
  dismissAfter,
  children,
  ...props
}: AlertProps) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const closable = Boolean(onClose) && !persistent
  const messageKey = typeof children === 'string' ? children : undefined

  useEffect(() => {
    if (!closable || dismissAfter == null || dismissAfter <= 0) return
    const timer = window.setTimeout(() => onCloseRef.current?.(), dismissAfter)
    return () => window.clearTimeout(timer)
  }, [closable, dismissAfter, messageKey])

  return (
    <div
      className={cn(alertVariants({ variant }), 'w-full min-w-0 items-center', className)}
      role="status"
      {...props}
    >
      {icon ?? icons[variant ?? 'info']}
      <div className="min-w-0 flex-1 wrap-anywhere">{children}</div>
      {closable ? (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onClose}
          className="ml-2 inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-current/40 text-current transition hover:bg-black/10 dark:hover:bg-white/10"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}
