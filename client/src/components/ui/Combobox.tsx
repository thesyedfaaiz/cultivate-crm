import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Search } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Input } from './Input'

export interface ComboboxProps<T> {
  query: string
  onQueryChange: (value: string) => void
  options: T[]
  getOptionId: (option: T) => string
  getOptionLabel: (option: T) => string
  getOptionDescription?: (option: T) => string | undefined
  onSelect: (option: T) => void
  loading?: boolean
  emptyText?: string
  errorText?: string
  placeholder?: string
  ariaLabel?: string
  leadingIcon?: ReactNode
}

/**
 * Text input with a suggestion menu. The menu is portaled to the document
 * so it stays above maps, drawers, and anything else that clips or covers
 * an absolutely positioned list.
 */
export function Combobox<T>({
  query,
  onQueryChange,
  options,
  getOptionId,
  getOptionLabel,
  getOptionDescription,
  onSelect,
  loading = false,
  emptyText,
  errorText,
  placeholder,
  ariaLabel,
  leadingIcon,
}: ComboboxProps<T>) {
  const listId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const [focused, setFocused] = useState(false)
  const [active, setActive] = useState(0)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0, openUp: false })

  const hasMenu = loading || Boolean(errorText) || Boolean(emptyText) || options.length > 0
  const open = focused && hasMenu

  useEffect(() => {
    setActive(0)
  }, [options])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    if (!anchor) return

    function place() {
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const openUp = spaceBelow < 180 && rect.top > spaceBelow
      setPosition({ top: openUp ? rect.top - 4 : rect.bottom + 4, left: rect.left, width: rect.width, openUp })
    }

    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, query, options, loading, emptyText, errorText])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setFocused(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  function select(option: T) {
    onSelect(option)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && options.length) {
      event.preventDefault()
      setFocused(true)
      setActive((current) => (current + 1) % options.length)
      return
    }
    if (event.key === 'ArrowUp' && options.length) {
      event.preventDefault()
      setFocused(true)
      setActive((current) => (current <= 0 ? options.length - 1 : current - 1))
      return
    }
    if (event.key === 'Escape') {
      if (!open) return
      event.preventDefault()
      event.stopPropagation()
      setFocused(false)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const option = open ? options[active] : undefined
      if (option) select(option)
    }
  }

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <ul
            ref={menuRef}
            id={listId}
            role="listbox"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
              transform: position.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[80] max-h-60 overflow-auto rounded-[14px] border border-line bg-cream-50 py-1 text-ink shadow-[0_18px_40px_rgba(21,32,24,0.28)]"
          >
            {loading && options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">Searching…</li>
            ) : null}
            {errorText ? <li className="px-3 py-2 text-sm text-muted">{errorText}</li> : null}
            {!loading && !errorText && emptyText && options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">{emptyText}</li>
            ) : null}
            {options.map((option, index) => {
              const description = getOptionDescription?.(option)
              const label = getOptionLabel(option)
              return (
                <li key={getOptionId(option)} role="presentation">
                  <button
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    className={cn(
                      'flex w-full flex-col gap-0.5 px-3 py-2 text-left',
                      index === active && 'bg-forest-100 text-forest-800 dark:bg-white/10 dark:text-ink',
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => select(option)}
                  >
                    <span className="truncate text-sm font-medium">{label}</span>
                    {description && description !== label ? (
                      <span className="truncate text-xs text-muted">{description}</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>,
          document.body,
        )
      : null

  return (
    <div ref={anchorRef}>
      <Input
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        leadingIcon={leadingIcon ?? <Search className="size-4" />}
      />
      {menu}
    </div>
  )
}
