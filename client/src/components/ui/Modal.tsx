import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton } from './IconButton'

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  drawer: 'ml-auto h-full max-w-xl rounded-none sm:rounded-l-[24px]',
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
  const isDrawer = size === 'drawer'
  /** Prevents the opening click from immediately closing via the backdrop. */
  const allowBackdropCloseRef = useRef(false)
  const backdropPointerDownRef = useRef(false)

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

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50',
        isDrawer ? 'flex justify-end' : 'flex items-center justify-center p-4',
      )}
    >
      <button
        type="button"
        aria-label="Close dialog"
        className="absolute inset-0 cursor-pointer bg-forest-950/45 backdrop-blur-[2px]"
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
          'relative z-10 flex w-full flex-col overflow-hidden border border-line bg-cream-50 shadow-[0_24px_80px_rgba(21,47,18,0.28)]',
          isDrawer
            ? 'h-full max-h-none rounded-none sm:rounded-l-[24px]'
            : 'max-h-[min(880px,calc(100vh-2rem))] rounded-[24px]',
          sizeClasses[size],
          className,
        )}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <div className="flex size-10 items-center justify-center rounded-full bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300">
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
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-cream-100/70 px-5 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
