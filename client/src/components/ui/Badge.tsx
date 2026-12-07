import { cva, type VariantProps } from 'class-variance-authority'
import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap backdrop-blur-md',
  {
    variants: {
      variant: {
        forest:
          'border border-forest-400/50 bg-forest-100 text-forest-800 dark:border-forest-400/30 dark:bg-forest-500/20 dark:text-forest-300',
        gold: 'border border-gold-400/55 bg-gold-100 text-gold-800 dark:border-gold-400/30 dark:bg-gold-500/20 dark:text-gold-300',
        cream:
          'border border-line bg-cream-100 text-ink dark:border-white/15 dark:bg-white/10',
        blue: 'border border-sky-400/50 bg-sky-100 text-sky-900 dark:border-sky-400/30 dark:bg-sky-500/20 dark:text-sky-300',
        purple:
          'border border-violet-400/50 bg-violet-100 text-violet-900 dark:border-violet-400/30 dark:bg-violet-500/20 dark:text-violet-300',
        orange:
          'border border-orange-400/50 bg-orange-100 text-orange-900 dark:border-orange-400/30 dark:bg-orange-500/20 dark:text-orange-300',
        danger:
          'border border-red-400/50 bg-red-100 text-danger dark:border-red-400/30 dark:bg-red-500/20 dark:text-red-300',
        success:
          'border border-emerald-400/50 bg-emerald-100 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-300',
        warning:
          'border border-amber-400/55 bg-amber-100 text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/20 dark:text-amber-200',
        locked:
          'border border-gold-400/55 bg-gold-100 text-gold-800 dark:border-gold-400/30 dark:bg-gold-500/20 dark:text-gold-300',
        muted:
          'border border-line bg-cream-200 text-muted dark:border-white/15 dark:bg-white/8 dark:text-muted',
        default:
          'border border-forest-400/50 bg-forest-100 text-forest-800 dark:border-forest-400/30 dark:bg-forest-500/20 dark:text-forest-300',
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
