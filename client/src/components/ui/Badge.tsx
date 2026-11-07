import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
  {
    variants: {
      variant: {
        forest:
          'bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300',
        gold: 'bg-gold-100 text-gold-700 dark:bg-gold-500/20 dark:text-gold-300',
        cream: 'bg-cream-200 text-ink dark:bg-cream-300 dark:text-ink',
        blue: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
        purple: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300',
        orange: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
        danger: 'bg-red-100 text-danger dark:bg-red-500/20 dark:text-red-300',
        success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
        warning: 'bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
        locked: 'bg-gold-100 text-gold-700 dark:bg-gold-500/20 dark:text-gold-300',
        muted: 'border border-line bg-cream-50 text-muted dark:bg-cream-200',
        default: 'bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300',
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
