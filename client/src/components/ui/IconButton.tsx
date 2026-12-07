import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

/** Circular icon control whose border stays visible on light and dark surfaces. */
export const outlineIconButtonClass =
  'border-ink/20 bg-white/80 text-muted hover:border-ink/35 hover:bg-white hover:text-ink dark:border-white/18 dark:bg-white/6 dark:hover:border-white/30 dark:hover:bg-white/10 dark:hover:text-ink'

export function IconButton({
  className,
  tone = 'muted',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'muted' | 'danger' | 'forest' | 'brand'
}) {
  return (
    <button
      className={cn(
        'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-55',
        tone === 'muted' &&
          'border-line bg-white text-muted backdrop-blur-md hover:border-ink/25 hover:bg-cream-100 hover:text-ink dark:border-white/15 dark:bg-white/5 dark:hover:border-white/30 dark:hover:bg-white/10',
        tone === 'danger' &&
          'border-red-300/70 bg-red-50 text-danger backdrop-blur-md hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20',
        tone === 'forest' &&
          'border-forest-400/50 bg-forest-100 text-forest-800 backdrop-blur-md hover:bg-forest-200 dark:border-forest-400/30 dark:bg-forest-500/15 dark:text-forest-300 dark:hover:bg-forest-500/25',
        tone === 'brand' &&
          'border-brand/40 bg-brand text-white shadow-[0_6px_14px_rgba(0,100,28,0.28)] hover:bg-brand-hover hover:text-white dark:border-forest-300/40 dark:shadow-[0_6px_16px_rgba(61,177,106,0.28)]',
        className,
      )}
      {...props}
      type="button"
    />
  )
}
