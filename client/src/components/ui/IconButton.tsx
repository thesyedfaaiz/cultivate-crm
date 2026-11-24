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
  tone?: 'muted' | 'danger' | 'forest'
}) {
  return (
    <button
      className={cn(
        'inline-flex size-8 cursor-pointer items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-55',
        tone === 'muted' &&
          'border-white/55 bg-white/40 text-muted backdrop-blur-md hover:bg-white/65 hover:text-ink dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10',
        tone === 'danger' &&
          'border-red-200/70 bg-red-50/70 text-danger backdrop-blur-md hover:bg-red-100/80 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20',
        tone === 'forest' &&
          'border-forest-200/70 bg-forest-50/70 text-forest-700 backdrop-blur-md hover:bg-forest-100/80 dark:border-forest-400/30 dark:bg-forest-500/10 dark:text-forest-300',
        className,
      )}
      {...props}
      type="button"
    />
  )
}
