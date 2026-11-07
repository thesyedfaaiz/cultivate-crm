import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

export type BreadcrumbItem = {
  label: string
  href?: string
}

/** Shared section crumbs — use with PageHeader everywhere (no separate Back links). */
export const crumb = {
  crm: { label: 'CRM', href: '/app' } satisfies BreadcrumbItem,
  admin: { label: 'Admin', href: '/app/settings/company' } satisfies BreadcrumbItem,
  clients: { label: 'Clients', href: '/app/clients' } satisfies BreadcrumbItem,
  quotes: { label: 'Quotes', href: '/app/quotes' } satisfies BreadcrumbItem,
  contracts: { label: 'Contracts', href: '/app/contracts' } satisfies BreadcrumbItem,
  projects: { label: 'Projects', href: '/app/projects' } satisfies BreadcrumbItem,
  services: { label: 'Services', href: '/app/services' } satisfies BreadcrumbItem,
  here: (label: string): BreadcrumbItem => ({ label }),
}

/** Marks the last crumb as the current page (never linked). */
export function pageCrumbs(...items: BreadcrumbItem[]): BreadcrumbItem[] {
  return items.map((item, index) =>
    index === items.length - 1 ? { label: item.label } : item,
  )
}

export function Breadcrumbs({
  items,
  className,
}: {
  items: BreadcrumbItem[]
  className?: string
}) {
  return (
    <nav className={cn('mb-2 text-sm text-muted', className)} aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center">
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          const content =
            !isLast && item.href ? (
              <Link
                to={item.href}
                className="font-medium text-muted transition hover:text-ink"
              >
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'font-medium text-ink/70' : undefined} aria-current={isLast ? 'page' : undefined}>
                {item.label}
              </span>
            )

          return (
            <li key={`${item.label}-${index}`} className="inline-flex items-center">
              {index > 0 ? <span className="mx-1.5 text-muted/60">›</span> : null}
              {content}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  icon,
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  breadcrumbs?: BreadcrumbItem[]
  icon?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {breadcrumbs?.length ? <Breadcrumbs items={pageCrumbs(...breadcrumbs)} /> : null}
        <div className="flex items-start gap-3">
          {icon ? (
            <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gold-100 text-gold-700">
              {icon}
            </div>
          ) : null}
          <div>
            <h1 className="text-[1.85rem] leading-tight font-extrabold tracking-tight text-ink">
              {title}
            </h1>
            {description ? (
              <p className="mt-1.5 max-w-[64ch] text-sm text-muted">{description}</p>
            ) : null}
          </div>
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  )
}
