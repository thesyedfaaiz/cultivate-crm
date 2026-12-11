import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Card } from './Card'
import { Tooltip } from './Tooltip'

type HeadingTag = 'h2' | 'h3'

/**
 * The app's section card: icon, heading, optional description, and an optional
 * info note or actions in the top-right. Chart panels, design dashboards, and
 * record sections all use this instead of a one-off header.
 */
export function SectionCard({
  title,
  description,
  icon,
  info,
  actions,
  children,
  className,
  bodyClassName,
  density = 'regular',
  heading: Heading = 'h2',
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  title?: ReactNode
  description?: ReactNode
  icon?: ReactNode
  /** Shown from the info button in the top-right, before actions. */
  info?: ReactNode
  actions?: ReactNode
  bodyClassName?: string
  /** Compact is for tight workspaces such as the drawings columns. */
  density?: 'regular' | 'compact'
  heading?: HeadingTag
}) {
  const compact = density === 'compact'
  const hasHeader = Boolean(title || description || icon || info || actions)

  return (
    <Card
      {...props}
      className={cn('flex h-full min-h-0 flex-col overflow-hidden', className)}
    >
      {hasHeader ? (
        <div
          className={cn(
            'flex shrink-0 justify-between gap-3',
            description ? 'items-start' : 'items-center',
            compact ? 'px-3 py-2.5' : 'px-5 py-4',
          )}
        >
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              {icon ? (
                <span
                  className={cn(
                    'inline-flex shrink-0 text-forest-600 dark:text-forest-300',
                    compact ? '[&_svg]:size-4' : '[&_svg]:size-5',
                  )}
                >
                  {icon}
                </span>
              ) : null}
              {title ? (
                <Heading
                  className={cn(
                    'min-w-0 font-bold text-ink',
                    compact ? 'text-sm leading-none' : 'text-lg leading-none',
                  )}
                >
                  {title}
                </Heading>
              ) : null}
            </div>
            {description ? (
              <p
                className={cn(
                  'text-muted',
                  compact ? 'mt-1 text-xs' : 'mt-1 text-sm',
                  icon && (compact ? 'pl-6' : 'pl-7'),
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {info || actions ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {info ? <Tooltip content={info} /> : null}
              {actions}
            </div>
          ) : null}
        </div>
      ) : null}
      {children != null ? (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            compact ? 'p-3' : 'p-5',
            bodyClassName,
          )}
        >
          {children}
        </div>
      ) : null}
    </Card>
  )
}
