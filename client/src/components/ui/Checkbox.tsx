import type { InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string
}

export function Checkbox({ className, label, id, ...props }: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 text-sm text-ink',
        props.disabled && 'cursor-not-allowed opacity-55',
      )}
    >
      <input
        id={id}
        type="checkbox"
        className={cn(
          'size-4 cursor-pointer rounded border-line text-forest-700 accent-forest-700 focus:ring-0 focus-visible:ring-1 focus-visible:ring-forest-500/20 disabled:cursor-not-allowed',
          className,
        )}
        {...props}
      />
      {label}
    </label>
  )
}
