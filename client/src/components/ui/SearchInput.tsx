import { Search } from 'lucide-react'
import type { InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export function SearchInput({
  className,
  shortcut = true,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { shortcut?: boolean }) {
  return (
    <div className={cn('relative w-full min-w-0 max-w-xl', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input
        className="cultivate-field h-11 w-full rounded-full pr-16 pl-10 text-sm"
        {...props}
      />
      {shortcut ? (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-line bg-cream-200/80 px-1.5 py-0.5 text-[11px] font-medium text-muted dark:bg-white/5">
          Ctrl + K
        </span>
      ) : null}
    </div>
  )
}
