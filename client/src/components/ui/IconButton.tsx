import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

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
          'border-line bg-cream-50 text-muted hover:bg-cream-200 hover:text-ink',
        tone === 'danger' &&
          'border-red-200 bg-red-50 text-danger hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20',
        tone === 'forest' &&
          'border-forest-200 bg-forest-50 text-forest-700 hover:bg-forest-100 dark:border-forest-400/30 dark:bg-forest-500/10 dark:text-forest-300',
        className,
      )}
      {...props}
      type="button"
    />
  )
}
