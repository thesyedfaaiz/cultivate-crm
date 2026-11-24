import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  size = 'md',
  className,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: ReactNode
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
}) {
  const track =
    size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'
  const thumb =
    size === 'sm'
      ? checked
        ? 'left-[18px] size-3.5'
        : 'left-0.5 size-3.5'
      : checked
        ? 'left-[22px] size-5'
        : 'left-0.5 size-5'

  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2.5 select-none',
        disabled && 'cursor-not-allowed opacity-55',
        className,
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative shrink-0 rounded-full transition',
          track,
          checked ? 'bg-brand' : 'bg-cream-400 dark:bg-cream-400',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 -translate-y-1/2 rounded-full bg-white shadow transition-all',
            thumb,
          )}
        />
      </button>
      {label ? <span className="text-sm font-medium text-ink">{label}</span> : null}
    </label>
  )
}
