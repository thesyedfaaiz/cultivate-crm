import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { controlMetrics, type ControlSize } from './controlSize'

export interface MultiSelectOption {
  value: string
  label: string
}

/**
 * Closed control matches Select. The menu stays open so more than one
 * option can be chosen. `minSelected` keeps the last required choice on.
 */
export function MultiSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select',
  leadingIcon,
  minSelected = 0,
  disabled = false,
  invalid = false,
  className,
  size = 'md',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  value: string[]
  onChange: (next: string[]) => void
  options: MultiSelectOption[]
  placeholder?: string
  leadingIcon?: ReactNode
  minSelected?: number
  disabled?: boolean
  invalid?: boolean
  className?: string
  size?: ControlSize
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const metrics = controlMetrics[size]
  const listId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, openUp: false })

  const selected = options.filter((option) => value.includes(option.value))
  const summary = selected.length ? selected.map((option) => option.label).join(', ') : placeholder

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    if (!anchor) return

    function place() {
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < 180 && rect.top > spaceBelow
      setPosition({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        openUp,
      })
    }

    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle(optionValue: string) {
    const has = value.includes(optionValue)
    if (has && value.length <= minSelected) return
    onChange(has ? value.filter((item) => item !== optionValue) : [...value, optionValue])
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((current) => (current + 1) % options.length)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      setActive((current) => (current <= 0 ? options.length - 1 : current - 1))
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      if (!open) return
      event.preventDefault()
      const option = options[active]
      if (option) toggle(option.value)
    }
  }

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-multiselectable="true"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
              transform: position.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[80] max-h-60 overflow-auto rounded-[14px] border border-line bg-cream-50 py-1 text-ink shadow-[0_18px_40px_rgba(21,32,24,0.28)]"
          >
            {options.map((option, index) => {
              const checked = value.includes(option.value)
              const locked = checked && value.length <= minSelected
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  disabled={locked}
                  className={cn(
                    'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm',
                    index === active && 'bg-forest-100 dark:bg-white/10',
                    locked ? 'cursor-default' : 'cursor-pointer',
                  )}
                  onMouseEnter={() => setActive(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => toggle(option.value)}
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded border',
                      checked
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-transparent text-transparent',
                    )}
                    aria-hidden
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  <span className="truncate font-medium">{option.label}</span>
                </button>
              )
            })}
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={anchorRef} className={cn('relative w-full', className)}>
      <button
        id={id}
        type="button"
        disabled={disabled || options.length === 0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={invalid || ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        onClick={() => {
          if (disabled || options.length === 0) return
          setOpen((current) => !current)
        }}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          'cultivate-field flex w-full cursor-pointer items-center text-left disabled:cursor-not-allowed',
          metrics.frame,
          metrics.padX,
          leadingIcon && metrics.padLeft,
          metrics.padRight,
        )}
      >
        {leadingIcon ? (
          <span
            className={cn(
              'pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80',
              metrics.iconLeft,
            )}
          >
            {leadingIcon}
          </span>
        ) : null}
        <span className={cn('truncate', selected.length === 0 && 'text-muted')}>{summary}</span>
      </button>
      <ChevronDown
        className={cn(
          'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted transition',
          metrics.iconRight,
          open && 'rotate-180',
        )}
      />
      {menu}
    </div>
  )
}
