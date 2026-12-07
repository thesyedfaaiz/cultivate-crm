import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '../../lib/cn'
import { controlMetrics, type ControlSize } from './controlSize'

export interface SearchableSelectOption {
  value: string
  label: string
  description?: string
}

/**
 * Closed control matches Select. The menu is a searchable list, portaled so
 * it stays above drawers and modals. Use it wherever the option list can grow.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select',
  searchPlaceholder = 'Search',
  emptyText = 'No matches',
  emptyLabel,
  disabled = false,
  invalid = false,
  leadingIcon,
  className,
  size = 'md',
  variant = 'select',
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  value: string
  onChange: (next: string) => void
  options: SearchableSelectOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  /** Row that clears the selection. Hidden while the search does not match it. */
  emptyLabel?: string
  disabled?: boolean
  invalid?: boolean
  leadingIcon?: ReactNode
  className?: string
  size?: ControlSize
  /**
   * `select` is a closed control that opens a searchable menu.
   * `field` is the search box itself: typing filters the list, and choosing a row calls onChange.
   */
  variant?: 'select' | 'field'
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const metrics = controlMetrics[size]
  const listId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, openUp: false })

  const selected = options.find((option) => option.value === value)
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const rows = options.filter((option) => {
      if (!needle) return true
      return (
        option.label.toLowerCase().includes(needle) ||
        option.description?.toLowerCase().includes(needle)
      )
    })
    if (!emptyLabel) return rows
    if (needle && !emptyLabel.toLowerCase().includes(needle)) return rows
    return [{ value: '', label: emptyLabel }, ...rows]
  }, [emptyLabel, options, query])

  useEffect(() => {
    setActive(0)
  }, [query, open])

  useEffect(() => {
    if (!open || variant === 'field') return
    const handle = window.setTimeout(() => searchRef.current?.focus(), 0)
    return () => window.clearTimeout(handle)
  }, [open, variant])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    if (!anchor) return

    function place() {
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < 240 && rect.top > spaceBelow
      setPosition({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, variant === 'field' ? 280 : 220),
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
  }, [open, variant, visible.length])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
      setQuery('')
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (!open || !listRef.current) return
    listRef.current.scrollTop = 0
  }, [open, query])

  useEffect(() => {
    if (!open) return
    const list = listRef.current
    if (!list) return
    const node = list.querySelector<HTMLElement>(`[data-index="${active}"]`)
    if (!node) return
    const top = node.offsetTop
    const bottom = top + node.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [active, open])

  function choose(next: string) {
    onChange(next)
    setOpen(false)
    setQuery('')
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        setActive(0)
        return
      }
      if (!visible.length) return
      setActive((current) => (current + 1) % visible.length)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        setActive(0)
        return
      }
      if (!visible.length) return
      setActive((current) => (current <= 0 ? visible.length - 1 : current - 1))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!open) return
      const option = visible[active]
      if (option?.value) choose(option.value)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      setQuery('')
    }
  }

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
              transform: position.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[80] overflow-hidden rounded-[14px] border border-line bg-cream-50 text-ink shadow-[0_18px_40px_rgba(21,32,24,0.28)]"
          >
            {variant === 'field' ? null : (
            <div className="border-b border-line p-2">
              <div className="relative">
                <Search
                  className={cn(
                    'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted',
                    metrics.iconLeft,
                  )}
                />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder={searchPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={searchPlaceholder}
                  aria-controls={listId}
                  aria-activedescendant={visible[active] ? `${listId}-${active}` : undefined}
                  className={cn('cultivate-field w-full', metrics.frame, metrics.padLeft)}
                />
              </div>
            </div>
            )}
            <div ref={listRef} className="max-h-60 overflow-auto py-1">
              {visible.length === 0 ? (
                <p className="px-3 py-2 text-sm text-muted">{emptyText}</p>
              ) : (
                visible.map((option, index) => {
                  const checked = option.value === value && option.value !== ''
                  return (
                    <button
                      key={option.value || '__empty'}
                      id={`${listId}-${index}`}
                      data-index={index}
                      type="button"
                      role="option"
                      aria-selected={checked || (option.value === '' && value === '')}
                      className={cn(
                        'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm',
                        index === active && 'bg-forest-100 dark:bg-white/10',
                      )}
                      onMouseEnter={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option.value)}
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
                      <span className="min-w-0">
                        <span className={cn('block truncate font-medium', option.value === '' && 'text-muted')}>
                          {option.label}
                        </span>
                        {option.description ? (
                          <span className="block truncate text-xs text-muted">{option.description}</span>
                        ) : null}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div ref={anchorRef} className={cn('relative w-full', className)}>
      {variant === 'field' ? (
        <>
          <Search
            className={cn(
              'pointer-events-none absolute top-1/2 z-10 size-4 -translate-y-1/2 text-muted',
              metrics.iconLeft,
            )}
          />
          <input
            ref={searchRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && visible[active] ? `${listId}-${active}` : undefined}
            aria-invalid={invalid || ariaInvalid || undefined}
            aria-describedby={ariaDescribedBy}
            disabled={disabled}
            value={query}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
            }}
            onFocus={() => {
              if (!disabled) setOpen(true)
            }}
            onKeyDown={onSearchKeyDown}
            className={cn(
              'cultivate-field w-full disabled:cursor-not-allowed',
              metrics.frame,
              metrics.padX,
              metrics.padLeft,
            )}
          />
        </>
      ) : (
        <>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
            aria-invalid={invalid || ariaInvalid || undefined}
            aria-describedby={ariaDescribedBy}
            onClick={() => {
              if (disabled) return
              setOpen((current) => !current)
              if (open) setQuery('')
            }}
            className={cn(
              'cultivate-field flex w-full cursor-pointer items-center text-left disabled:cursor-not-allowed',
              metrics.frame,
              metrics.padX,
              metrics.padRight,
              leadingIcon && metrics.padLeft,
            )}
          >
            {leadingIcon ? (
              <span
                className={cn(
                  'pointer-events-none absolute top-1/2 -translate-y-1/2 text-forest-700/75 dark:text-forest-300/80',
                  metrics.iconLeft,
                )}
              >
                {leadingIcon}
              </span>
            ) : null}
            <span className={cn('truncate', !selected && 'text-muted')}>{selected?.label ?? placeholder}</span>
          </button>
          <ChevronDown
            className={cn(
              'pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted transition',
              metrics.iconRight,
              open && 'rotate-180',
            )}
          />
        </>
      )}
      {menu}
    </div>
  )
}
