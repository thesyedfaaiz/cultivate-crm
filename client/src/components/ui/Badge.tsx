import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur-md',
  {
    variants: {
      variant: {
        forest:
          'border border-forest-300/40 bg-forest-100/70 text-forest-700 dark:border-forest-400/25 dark:bg-forest-500/20 dark:text-forest-300',
        gold: 'border border-gold-300/50 bg-gold-100/70 text-gold-700 dark:border-gold-400/25 dark:bg-gold-500/20 dark:text-gold-300',
        cream: 'border border-white/50 bg-white/45 text-ink dark:border-white/10 dark:bg-white/10',
        blue: 'border border-sky-300/40 bg-sky-100/70 text-sky-800 dark:border-sky-400/25 dark:bg-sky-500/20 dark:text-sky-300',
        purple:
          'border border-violet-300/40 bg-violet-100/70 text-violet-800 dark:border-violet-400/25 dark:bg-violet-500/20 dark:text-violet-300',
        orange:
          'border border-orange-300/40 bg-orange-100/70 text-orange-800 dark:border-orange-400/25 dark:bg-orange-500/20 dark:text-orange-300',
        danger:
          'border border-red-300/40 bg-red-100/70 text-danger dark:border-red-400/25 dark:bg-red-500/20 dark:text-red-300',
        success:
          'border border-emerald-300/40 bg-emerald-100/70 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-500/20 dark:text-emerald-300',
        warning:
          'border border-amber-300/40 bg-amber-100/70 text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/20 dark:text-amber-200',
        locked:
          'border border-gold-300/50 bg-gold-100/70 text-gold-700 dark:border-gold-400/25 dark:bg-gold-500/20 dark:text-gold-300',
        muted:
          'border border-white/50 bg-white/40 text-muted dark:border-white/10 dark:bg-white/5',
        default:
          'border border-forest-300/40 bg-forest-100/70 text-forest-700 dark:border-forest-400/25 dark:bg-forest-500/20 dark:text-forest-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  icon?: ReactNode
}

export function Badge({ className, variant, icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {icon}
      {children}
    </span>
  )
}
