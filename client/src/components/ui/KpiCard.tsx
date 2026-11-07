import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Card } from './Card'

const toneStyles = {
  forest: 'bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300',
  gold: 'bg-gold-100 text-gold-700 dark:bg-gold-500/20 dark:text-gold-300',
  orange: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
  blue: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  purple: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  cream: 'bg-cream-200 text-ink',
} as const

export function KpiCard({
  label,
  value,
  icon,
  tone = 'forest',
  highlight = false,
  className,
}: {
  label: string
  value: ReactNode
  icon?: ReactNode
  tone?: keyof typeof toneStyles
  highlight?: boolean
  className?: string
}) {
  return (
    <Card
      className={cn(
        'flex items-center gap-3.5 px-4 py-4',
        highlight &&
          'border-gold-400/50 bg-forest-800 text-white shadow-[0_12px_28px_rgba(21,47,18,0.22)] dark:bg-forest-700',
        className,
      )}
    >
      {icon ? (
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-2xl',
            highlight ? 'bg-white/10 text-gold-300' : toneStyles[tone],
          )}
        >
          {icon}
        </div>
      ) : null}
      <div className="min-w-0">
        <div
          className={cn(
            'truncate text-2xl font-extrabold tracking-tight',
            highlight ? 'text-white' : 'text-ink',
          )}
        >
          {value}
        </div>
        <div className={cn('text-sm', highlight ? 'text-white/75' : 'text-muted')}>{label}</div>
      </div>
    </Card>
  )
}

export function KpiGrid({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4', className)}
      {...props}
    />
  )
}
