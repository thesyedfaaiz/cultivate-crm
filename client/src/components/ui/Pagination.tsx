import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton } from './IconButton'

export interface PaginationProps {
  page: number
  pageCount: number
  totalLabel?: string
  onChange: (page: number) => void
  className?: string
}

/** A window around the current page, with the first and last page always included. */
function pageWindow(page: number, pageCount: number): Array<number | 'gap'> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1)

  const wanted = [1, pageCount, page - 1, page, page + 1].filter(
    (value, index, all) => value >= 1 && value <= pageCount && all.indexOf(value) === index,
  )
  wanted.sort((a, b) => a - b)

  const windowed: Array<number | 'gap'> = []
  wanted.forEach((value, index) => {
    const previous = wanted[index - 1]
    if (previous !== undefined && value - previous > 1) windowed.push('gap')
    windowed.push(value)
  })
  return windowed
}

export function Pagination({ page, pageCount, totalLabel, onChange, className }: PaginationProps) {
  const pages = pageWindow(page, pageCount)
  const showButtons = pageCount > 1

  return (
    <nav
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-3 px-1 py-3', className)}
    >
      <p className="text-sm text-muted">{totalLabel}</p>
      {showButtons ? (
        <div className="flex max-w-full flex-wrap items-center gap-1.5">
          <IconButton
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onChange(Math.max(1, page - 1))}
          >
            <ChevronLeft className="size-4" />
          </IconButton>
          {pages.map((item, index) =>
            item === 'gap' ? (
              <span key={`gap-${index}`} aria-hidden className="px-1 text-sm text-muted">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                onClick={() => onChange(item)}
                className={cn(
                  'inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition',
                  item === page
                    ? 'bg-brand text-white shadow-[0_1px_2px_rgba(16,24,40,0.08),0_4px_10px_rgba(0,100,28,0.28)]'
                    : 'cultivate-glass-soft text-ink hover:bg-white/60 dark:hover:bg-white/10',
                )}
              >
                {item}
              </button>
            ),
          )}
          <IconButton
            aria-label="Next page"
            disabled={page >= pageCount}
            onClick={() => onChange(Math.min(pageCount, page + 1))}
          >
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      ) : null}
    </nav>
  )
}
