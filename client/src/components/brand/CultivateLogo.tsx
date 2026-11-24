import { cn } from '../../lib/cn'
import { mediaUrl } from '../../lib/media'
import logoUrl from '../../assets/brand/cultivate-logo.png'
import markUrl from '../../assets/brand/cultivate-mark.png'

type LogoVariant = 'mark' | 'full'
type LogoSize = 'sm' | 'md' | 'lg'

const fullHeight: Record<LogoSize, string> = {
  sm: 'h-8',
  md: 'h-12',
  lg: 'h-16',
}

const markSize: Record<LogoSize, string> = {
  sm: 'size-8',
  md: 'size-10',
  lg: 'size-12',
}

export function CultivateMark({
  className,
  title = 'Cultivate',
  src,
}: {
  className?: string
  title?: string
  src?: string | null
}) {
  return (
    <img
      src={mediaUrl(src) ?? markUrl}
      alt={title}
      className={cn('shrink-0 object-contain', className)}
    />
  )
}

export function CultivateLogo({
  variant = 'full',
  size = 'md',
  className,
  markClassName,
  src,
  title = 'Cultivate',
}: {
  variant?: LogoVariant
  size?: LogoSize
  className?: string
  markClassName?: string
  /** Company logo. The Cultivate mark is used when a company has not uploaded one. */
  src?: string | null
  title?: string
  wordmarkClassName?: string
  showTagline?: boolean
}) {
  if (variant === 'mark') {
    return (
      <CultivateMark
        src={src}
        className={cn(markSize[size], markClassName, className)}
        title={title}
      />
    )
  }

  return (
    <img
      src={mediaUrl(src) ?? logoUrl}
      alt={title}
      className={cn('w-auto max-w-full object-contain object-left', fullHeight[size], className)}
    />
  )
}
