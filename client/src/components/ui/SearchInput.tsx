import { Search } from 'lucide-react'
import { useEffect, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

function shortcutLabel() {
  if (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)) return '⌘K'
  return 'Ctrl + K'
}

/**
 * Ctrl+K (Cmd+K on a Mac) focuses the first visible search field. The badge
 * is only painted when `shortcut` is on, and only those fields are targeted.
 */
export function SearchInput({
  className,
  shortcut = true,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { shortcut?: boolean }) {
  useEffect(() => {
    if (!shortcut) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.shiftKey) return
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      const fields = [
        ...document.querySelectorAll<HTMLInputElement>('input[data-search-shortcut]'),
      ]
      const target = fields.find((field) => field.getClientRects().length > 0)
      if (!target) return
      event.preventDefault()
      target.focus()
      target.select()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [shortcut])

  return (
    <div className={cn('relative w-full min-w-0 max-w-xl', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <input
        {...props}
        className="cultivate-field h-11 w-full rounded-full pr-16 pl-10 text-sm"
        data-search-shortcut={shortcut ? '' : undefined}
      />
      {shortcut ? (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-line bg-cream-200/80 px-1.5 py-0.5 text-xs font-medium text-muted dark:bg-white/5">
          {shortcutLabel()}
        </span>
      ) : null}
    </div>
  )
}
