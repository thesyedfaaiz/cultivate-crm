import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton } from './IconButton'

export function Pagination({
  page,
  pageCount,
  totalLabel,
  onChange,
  className,
}: {
  page: number
  pageCount: number
  totalLabel?: string
  onChange: (page: number) => void
  className?: string
}) {
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1).slice(0, 7)

  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 px-1 py-3', className)}>
      <p className="text-sm text-muted">{totalLabel}</p>
      <div className="flex items-center gap-1.5">
        <IconButton
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="size-4" />
        </IconButton>
        {pages.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onChange(item)}
            className={cn(
              'inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold transition',
              item === page
                ? 'bg-gold-500 text-forest-950'
                : 'border border-line bg-cream-50 text-ink hover:bg-cream-200',
            )}
          >
            {item}
          </button>
        ))}
        <IconButton
          aria-label="Next page"
          disabled={page >= pageCount}
          onClick={() => onChange(Math.min(pageCount, page + 1))}
        >
          <ChevronRight className="size-4" />
        </IconButton>
      </div>
    </div>
  )
}
