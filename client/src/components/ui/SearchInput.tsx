import { Search } from 'lucide-react'
import type { InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function SearchInput({
  className,
  shortcut = true,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { shortcut?: boolean }) {
  return (
    <div className={cn('relative w-full max-w-xl', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input
        className={cn(
          'h-11 w-full rounded-full border border-line bg-cream-50 pr-16 pl-10 text-sm text-ink outline-none transition placeholder:text-muted/80 focus:border-forest-500 focus:ring-2 focus:ring-forest-500/15 dark:bg-black/25 dark:placeholder:text-muted',
        )}
        {...props}
      />
      {shortcut ? (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-line bg-cream-100 px-1.5 py-0.5 text-[11px] font-medium text-muted">
          Ctrl + K
        </span>
      ) : null}
    </div>
  )
}
