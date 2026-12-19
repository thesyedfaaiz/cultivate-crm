import type { ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'
import { IconButton } from './IconButton'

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
  design: { label: 'Design & approval', href: '/app/design' } satisfies BreadcrumbItem,
  /** @deprecated use crumb.design */
  drawings: { label: 'Design & approval', href: '/app/design' } satisfies BreadcrumbItem,
  services: { label: 'Services', href: '/app/services' } satisfies BreadcrumbItem,
  vendors: { label: 'Vendors', href: '/app/vendors' } satisfies BreadcrumbItem,
  partners: { label: 'Partners', href: '/app/partners' } satisfies BreadcrumbItem,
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
    <nav className={cn('mb-1 text-sm text-muted', className)} aria-label="Breadcrumb">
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
  onRefresh,
  refreshing = false,
  className,
  meta,
}: {
  title: string
  description?: string
  actions?: ReactNode
  breadcrumbs?: BreadcrumbItem[]
  icon?: ReactNode
  onRefresh?: () => void
  refreshing?: boolean
  className?: string
  meta?: ReactNode
}) {
  return (
    <div
      className={cn(
        /* No bottom margin — the parent Stack's gap owns spacing to the next
           section, otherwise the two stack up. */
        'flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {breadcrumbs?.length ? (
          <Breadcrumbs items={pageCrumbs(...breadcrumbs)} className="mb-1" />
        ) : null}
        <div className="flex items-center gap-2.5">
          {icon ? (
            <div className="cultivate-icon-badge size-9 shrink-0 rounded-full border-[1.5px] border-[#8ed99a] bg-[#d6f6da] text-[#0b7a12] dark:border-[#1c8a3c] dark:bg-[#0b7a12]/30 dark:text-[#7dce86]">
              {icon}
            </div>
          ) : null}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-xl leading-tight font-extrabold tracking-tight break-words text-ink">
                {title}
              </h1>
              {meta}
            </div>
            {description ? (
              <p
                className="cultivate-page-description mt-0.5 max-w-[72ch] text-sm text-muted"
                title={description}
              >
                {description}
              </p>
            ) : null}
          </div>
        </div>
      </div>
      {onRefresh || actions ? (
        <div className="cultivate-actions">
          {onRefresh ? (
            <IconButton
              aria-label="Refresh"
              title="Refresh"
              onClick={() => {
                if (!refreshing) onRefresh()
              }}
            >
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
            </IconButton>
          ) : null}
          {actions}
        </div>
      ) : null}
    </div>
  )
}
