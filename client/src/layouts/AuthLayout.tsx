import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '../components/theme/ThemeToggle'
import { cn } from '../lib/cn'

export function AuthBrand() {
  return (
    <div className="mb-6 text-center">
      <div className="mb-3 inline-flex items-center gap-2">
        <div className="flex size-10 items-center justify-center rounded-full bg-forest-800 text-gold-300 dark:bg-forest-600 dark:ring-1 dark:ring-gold-400/40">
          C
        </div>
        <div className="text-left">
          <div className="text-lg font-extrabold tracking-[0.06em] text-forest-800 dark:text-forest-200">
            CULTIVATE
          </div>
          <div className="text-[11px] text-forest-600 dark:text-forest-300">
            Maintenance & Preservation
          </div>
        </div>
      </div>
      <div className="mx-auto h-px w-24 bg-gold-400/70" />
    </div>
  )
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'md',
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
  maxWidth?: 'md' | 'lg'
}) {
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-4">
      <div className="cultivate-auth-shell absolute inset-0" />
      <div className="absolute inset-0 bg-forest-950/30 dark:bg-forest-950/45" />
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <div
        className={cn(
          'cultivate-glass relative z-10 w-full rounded-[32px] px-7 py-8 shadow-[0_30px_80px_rgba(21,47,18,0.28)] sm:px-8 sm:py-9',
          maxWidth === 'lg' ? 'max-w-2xl' : 'max-w-md',
        )}
      >
        <AuthBrand />
        <div className="mb-5 text-center">
          <h1 className="text-3xl font-extrabold text-ink">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>

        {children}

        {footer}

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-muted">
          <span className="flex size-5 items-center justify-center rounded-full bg-forest-100 text-[10px] font-bold text-forest-700 dark:bg-forest-500/20 dark:text-forest-300">
            C
          </span>
          © Cultivate Maintenance & Preservation
        </div>
      </div>
    </div>
  )
}

export function AuthFooterLink({
  prompt,
  to,
  label,
}: {
  prompt: string
  to: string
  label: string
}) {
  return (
    <p className="mt-5 text-center text-sm text-muted">
      {prompt}{' '}
      <Link to={to} className="font-semibold text-forest-700 underline-offset-2 hover:underline dark:text-gold-300">
        {label}
      </Link>
    </p>
  )
}
