import { cn } from '../../lib/cn'

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '—'
  const letters = parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}` : name.trim().slice(0, 2)
  return letters.toUpperCase()
}

/** Shown where a company has no uploaded logo. */
export function CompanyNameMark({
  name,
  compact = false,
  className,
}: {
  name: string
  compact?: boolean
  className?: string
}) {
  const label = name.trim() || 'Company'
  if (compact) {
    return (
      <span
        title={label}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand text-xs font-semibold text-white',
          className,
        )}
      >
        {initials(label)}
      </span>
    )
  }

  return (
    <span title={label} className={cn('truncate text-sm font-semibold tracking-tight text-ink', className)}>
      {label}
    </span>
  )
}
