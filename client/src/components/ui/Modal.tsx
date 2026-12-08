import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { isTopOverlay, pushOverlay } from '../../lib/overlayStack'
import { IconButton } from './IconButton'

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
} as const

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  icon,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: keyof typeof sizeClasses
  icon?: ReactNode
  className?: string
}) {
  const titleId = useId()
  /** Prevents the opening click from immediately closing via the backdrop. */
  const allowBackdropCloseRef = useRef(false)
  const backdropPointerDownRef = useRef(false)
  const overlayIdRef = useRef<symbol>(Symbol('modal'))

  useEffect(() => {
    if (!open) {
      allowBackdropCloseRef.current = false
      return
    }

    allowBackdropCloseRef.current = false
    const timer = window.setTimeout(() => {
      allowBackdropCloseRef.current = true
    }, 100)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const overlayId = overlayIdRef.current
    const popOverlay = pushOverlay(overlayId)

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isTopOverlay(overlayId)) onClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      popOverlay()
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 cursor-pointer bg-forest-950/40 backdrop-blur-[6px]"
        onPointerDown={(event) => {
          backdropPointerDownRef.current = event.target === event.currentTarget
        }}
        onClick={() => {
          if (!allowBackdropCloseRef.current) return
          if (!backdropPointerDownRef.current) return
          onClose()
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'cultivate-glass-strong relative z-10 flex w-full max-h-[min(880px,calc(100vh-2rem))] flex-col overflow-hidden rounded-[24px]',
          sizeClasses[size],
          className,
        )}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <div className="flex size-10 items-center justify-center rounded-full bg-forest-500/15 text-forest-700 ring-1 ring-white/40 dark:bg-forest-500/20 dark:text-forest-300 dark:ring-white/10">
                {icon}
              </div>
            ) : null}
            <div className="min-w-0">
              <h2 id={titleId} className="text-xl font-bold text-ink">
                {title}
              </h2>
              {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
            </div>
          </div>
          <IconButton aria-label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 [contain:paint]">{children}</div>
        {footer ? (
          <div className="cultivate-actions cultivate-actions-end relative z-10 shrink-0 border-t border-line bg-[var(--glass-fill-strong)] px-5 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
