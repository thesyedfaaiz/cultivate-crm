import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { isTopOverlay, pushOverlay } from '../../lib/overlayStack'
import { IconButton } from './IconButton'

const widthClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
} as const

export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'md',
  icon,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  width?: keyof typeof widthClasses
  icon?: ReactNode
  className?: string
}) {
  const titleId = useId()
  const allowBackdropCloseRef = useRef(false)
  const backdropPointerDownRef = useRef(false)
  const overlayIdRef = useRef<symbol>(Symbol('drawer'))
  const [mounted, setMounted] = useState(open)
  const [entered, setEntered] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      const frame = window.requestAnimationFrame(() => {
        setEntered(true)
      })
      return () => window.cancelAnimationFrame(frame)
    }

    setEntered(false)
    const timer = window.setTimeout(() => setMounted(false), 280)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!mounted) {
      allowBackdropCloseRef.current = false
      return
    }

    allowBackdropCloseRef.current = false
    const timer = window.setTimeout(() => {
      allowBackdropCloseRef.current = true
    }, 120)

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
  }, [mounted, onClose])

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close drawer"
        className={cn(
          'absolute inset-0 cursor-pointer bg-forest-950/40 transition-opacity duration-[280ms] ease-out',
          entered ? 'opacity-100 backdrop-blur-[6px]' : 'opacity-0',
        )}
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
          'cultivate-glass-strong relative z-10 flex h-full w-full flex-col overflow-hidden rounded-none border-y-0 border-r-0 shadow-[-18px_0_48px_rgba(21,47,18,0.18)] transition-transform duration-[280ms] ease-out sm:rounded-l-[24px]',
          widthClasses[width],
          entered ? 'translate-x-0' : 'translate-x-full',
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

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="cultivate-actions cultivate-actions-end bg-white/20 px-5 py-4 backdrop-blur-md dark:bg-white/[0.04]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
