import type { LucideIcon } from 'lucide-react'
import { Banknote, CreditCard, Landmark, Receipt } from 'lucide-react'
import { cn } from '../../lib/cn'
import { paymentMethodLabel } from '../../lib/paymentMethods'

const STYLES: Record<string, { icon: LucideIcon; className: string }> = {
  bank_transfer: {
    icon: Landmark,
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  },
  card: {
    icon: CreditCard,
    className: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  },
  check: {
    icon: Receipt,
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200',
  },
  cash: {
    icon: Banknote,
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  },
}

/** Colored method chip used in every payments table. */
export function PaymentMethodPill({ method }: { method?: string | null }) {
  const label = paymentMethodLabel(method)
  if (!label) return <span className="text-muted">—</span>
  const style = STYLES[method ?? '']
  const Icon = style?.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
        style?.className ?? 'bg-stone-100 text-stone-600 dark:bg-white/10 dark:text-stone-300',
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
      {label}
    </span>
  )
}
