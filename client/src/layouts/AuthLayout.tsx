import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CultivateLogo, CultivateMark } from '../components/brand/CultivateLogo'
import { ThemeToggle } from '../components/theme/ThemeToggle'
import { cn } from '../lib/cn'

export function AuthBrand() {
  return (
    <div className="mb-6 text-center">
      <div className="mb-3 flex justify-center">
        <CultivateLogo variant="full" size="lg" className="justify-center text-left" />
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
    <div className="relative grid min-h-screen min-w-0 place-items-center overflow-x-hidden p-4">
      <div className="cultivate-auth-shell absolute inset-0" />
      <div className="absolute inset-0 bg-forest-950/30 dark:bg-forest-950/45" />
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <div
        className={cn(
          'cultivate-glass-strong relative z-10 w-full min-w-0 rounded-[32px] px-5 py-8 sm:px-8 sm:py-9',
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
          <CultivateMark className="size-5" title="Cultivate" />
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
      <Link
        to={to}
        className="font-semibold text-forest-700 underline-offset-2 hover:underline dark:text-gold-300"
      >
        {label}
      </Link>
    </p>
  )
}
