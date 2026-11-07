import { cn } from '../../lib/cn'

export function Spinner({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'size-5 animate-spin rounded-full border-2 border-forest-200 border-t-forest-700',
        className,
      )}
      aria-label="Loading"
    />
  )
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[28vh] items-center justify-center gap-3 text-muted">
      <Spinner />
      <span className="text-sm">{label}</span>
    </div>
  )
}
