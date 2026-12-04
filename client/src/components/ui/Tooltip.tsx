import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'
import { cn } from '../../lib/cn'

type Side = 'top' | 'bottom'

/**
 * Short note on hover, focus, or click. Portaled so panels and drawers
 * cannot clip it. With no children, the trigger is an info icon.
 */
export function Tooltip({
  content,
  children,
  label = 'More information',
  side = 'top',
  className,
  tabIndex,
}: {
  content: ReactNode
  children?: ReactNode
  label?: string
  side?: Side
  className?: string
  tabIndex?: number
}) {
  const tooltipId = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const pinned = useRef(false)
  const timer = useRef<number | null>(null)
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ top: number; left: number; side: Side }>({
    top: 0,
    left: 0,
    side,
  })

  function clearTimer() {
    if (timer.current === null) return
    window.clearTimeout(timer.current)
    timer.current = null
  }

  function show(immediate = false) {
    clearTimer()
    if (immediate || pinned.current) {
      setOpen(true)
      return
    }
    timer.current = window.setTimeout(() => setOpen(true), 120)
  }

  function hide() {
    clearTimer()
    if (pinned.current) return
    timer.current = window.setTimeout(() => {
      if (!pinned.current) setOpen(false)
    }, 140)
  }

  function close() {
    pinned.current = false
    clearTimer()
    setOpen(false)
  }

  useEffect(() => () => clearTimer(), [])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = anchorRef.current
    if (!anchor) return

    function placeTooltip() {
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const width = 240
      const center = rect.left + rect.width / 2
      const left = Math.min(Math.max(center, 12 + width / 2), window.innerWidth - 12 - width / 2)
      const spaceAbove = rect.top
      const spaceBelow = window.innerHeight - rect.bottom
      const nextSide: Side =
        side === 'top'
          ? spaceAbove < 80 && spaceBelow > spaceAbove
            ? 'bottom'
            : 'top'
          : spaceBelow < 80 && spaceAbove > spaceBelow
            ? 'top'
            : 'bottom'
      setPlace({
        top: nextSide === 'top' ? rect.top - 8 : rect.bottom + 8,
        left,
        side: nextSide,
      })
    }

    placeTooltip()
    window.addEventListener('scroll', placeTooltip, true)
    window.addEventListener('resize', placeTooltip)
    return () => {
      window.removeEventListener('scroll', placeTooltip, true)
      window.removeEventListener('resize', placeTooltip)
    }
  }, [open, side, content])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') close()
    }
    function onPointerDown(event: PointerEvent) {
      if (!anchorRef.current?.contains(event.target as Node)) close()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  const bubble =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              top: place.top,
              left: place.left,
              transform: place.side === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
            onMouseEnter={() => show(true)}
            onMouseLeave={hide}
            className="fixed z-[80] w-max max-w-60 rounded-xl border border-line bg-cream-50 px-3 py-2 text-left text-xs leading-relaxed text-ink shadow-[0_18px_40px_rgba(21,32,24,0.28)]"
          >
            {content}
            <span
              aria-hidden
              className={cn(
                'absolute left-1/2 size-2 -translate-x-1/2 rotate-45 border-line bg-cream-50',
                place.side === 'top' ? '-bottom-1 border-r border-b' : '-top-1 border-t border-l',
              )}
            />
          </div>,
          document.body,
        )
      : null

  return (
    <span
      ref={anchorRef}
      tabIndex={tabIndex}
      className={cn(
        'inline-flex',
        tabIndex !== undefined &&
          'rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-forest-500/40',
        className,
      )}
      onMouseEnter={() => show(false)}
      onMouseLeave={hide}
      onFocus={() => show(true)}
      onBlur={close}
    >
      {children ?? (
        <button
          type="button"
          aria-label={label}
          aria-describedby={open ? tooltipId : undefined}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (pinned.current) close()
            else {
              pinned.current = true
              show(true)
            }
          }}
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition hover:text-ink focus:outline-none focus-visible:ring-1 focus-visible:ring-forest-500/40"
        >
          <Info className="size-3.5" />
        </button>
      )}
      {bubble}
    </span>
  )
}

/**
 * Explains a disabled control. The control itself ignores the pointer so
 * hover and keyboard focus land on the wrapper and the tooltip can open.
 */
export function DisabledHint({
  reason,
  children,
  className,
}: {
  reason?: string | null
  children: ReactNode
  className?: string
}) {
  if (!reason) return <>{children}</>
  return (
    <Tooltip content={reason} tabIndex={0} className={cn('cursor-not-allowed', className)}>
      <span className={cn('pointer-events-none inline-flex', className)}>{children}</span>
    </Tooltip>
  )
}
