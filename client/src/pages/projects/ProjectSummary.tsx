import type { ReactNode } from 'react'
import { CalendarDays, CircleDot, ClipboardList, Coins, ExternalLink, FileSignature, Info, Truck, User, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert, ProgressDonut, Skeleton } from '../../components/ui'
import { cn } from '../../lib/cn'
import { money, type projectCostSummary } from '../../types/project'
import type { PaymentSummary } from '../../types/payment'
import type { RecurringBilling } from '../../types/project'

type CostSummary = ReturnType<typeof projectCostSummary>

function oneDecimal(value: number) {
  return `${value.toFixed(1)}%`
}

function wholePercent(value: number) {
  return `${Math.round(value)}%`
}

function CostRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="inline-flex items-center gap-2 text-ink">
        <span className="text-muted">{icon}</span>
        {label}
      </span>
      <span className="font-medium text-ink">{value}</span>
    </div>
  )
}

function SummaryMetricsSkeleton({
  client,
  partner,
}: {
  client: boolean
  partner: boolean
}) {
  return (
    <div className="space-y-3" aria-busy="true" aria-hidden>
      {client ? (
        <div className="rounded-2xl border border-gold-300/70 bg-gold-50 px-3.5 py-3 dark:border-gold-400/25 dark:bg-gold-500/10">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-2 min-w-8 flex-1 rounded-full" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="mt-2 h-9 w-full rounded-lg" />
          <Skeleton className="mt-2 h-3 w-64" />
        </div>
      ) : null}
      {partner ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-3 dark:border-sky-400/25 dark:bg-sky-500/10">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-2 min-w-8 flex-1 rounded-full" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="mt-2 h-9 w-full rounded-lg" />
          <Skeleton className="mt-2 h-3 w-56" />
        </div>
      ) : null}
    </div>
  )
}

function OpenTab({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-forest-700 hover:underline dark:text-forest-300"
    >
      Open tab
      <ExternalLink className="size-3" />
    </button>
  )
}

function Track({
  value,
  className,
  barClassName,
}: {
  value: number
  className?: string
  barClassName?: string
}) {
  const width = Math.max(0, Math.min(100, value))
  return (
    <div className={cn('h-2 flex-1 overflow-hidden rounded-full bg-cream-300/80 dark:bg-white/10', className)}>
      <div className={cn('h-full rounded-full bg-forest-600', barClassName)} style={{ width: `${width}%` }} />
    </div>
  )
}

export function ProjectSummary({
  designOnly,
  canViewCosts,
  canViewPayments,
  canSeeContracts,
  clientName,
  contract,
  manager,
  designers,
  progress,
  progressEmpty,
  quoteSubtotal,
  quoteDiscount,
  quoteMargin,
  quoteCost,
  costSummary,
  payments,
  paymentsLoading,
  recurring,
  recurringBilling,
  closeout,
  onOpenPayments,
}: {
  designOnly: boolean
  canViewCosts: boolean
  canViewPayments: boolean
  canSeeContracts: boolean
  clientName: string
  contract: { _id: string; contractNumber: string } | null
  manager: string
  designers: string
  progress: number
  progressEmpty: boolean
  quoteSubtotal?: number
  quoteDiscount?: number
  quoteMargin?: number
  quoteCost?: number
  costSummary: CostSummary | null
  payments?: PaymentSummary
  paymentsLoading: boolean
  recurring: boolean
  recurringBilling?: RecurringBilling | null
  closeout: string
  onOpenPayments: (side: 'client' | 'partner') => void
}) {
  const showProfit =
    !designOnly && canViewCosts && typeof quoteSubtotal === 'number' && typeof quoteCost === 'number'
  const sell = showProfit ? quoteSubtotal - (quoteDiscount ?? 0) : 0
  const profit = showProfit ? (typeof quoteMargin === 'number' ? quoteMargin : sell - quoteCost) : 0
  const onCost = showProfit && quoteCost > 0 ? (profit / quoteCost) * 100 : null
  const profitShare = showProfit && sell > 0 && profit > 0 ? (profit / sell) * 100 : 0
  const costShare = showProfit && sell > 0 ? (profit > 0 ? (quoteCost / sell) * 100 : 100) : 0
  const actualReady = Boolean(
    showProfit && costSummary && costSummary.serviceCount > 0 && costSummary.allStagedRecorded,
  )
  const actualProfit = actualReady ? sell - costSummary!.actual : null

  const contractBalance = payments?.contract ?? payments?.contracts?.[0]
  const received = contractBalance?.received ?? payments?.received ?? 0
  const contractValue = contractBalance?.currentValue ?? 0
  const clientDue = Math.max(0, contractBalance?.balance ?? payments?.outstanding ?? 0)
  const clientPercent = contractValue > 0 ? Math.min(100, (received / contractValue) * 100) : 0

  const partners = payments?.partners
  const owed = partners?.owed ?? 0
  const paid = partners?.paid ?? 0
  const partnerDue = Math.max(0, partners?.balance ?? owed - paid)
  const partnerPercent = owed > 0 ? Math.min(100, (paid / owed) * 100) : 0

  const showClient = !designOnly && canViewPayments
  const showPartnerPay = !designOnly && canViewPayments
  const hasPartners =
    (partners?.people.length ?? 0) > 0 || (partners?.owed ?? 0) > 0 || (partners?.paid ?? 0) > 0
  const showJobCost = !designOnly && canViewCosts && !recurring && Boolean(costSummary)
  const paymentsPending = paymentsLoading && (showClient || showPartnerPay)

  return (
    <div className="space-y-3">
      {showProfit ? (
        <section className="rounded-2xl border border-forest-200/80 bg-forest-50 px-3.5 py-3 dark:border-forest-400/20 dark:bg-forest-500/10">
          <p className="text-sm font-bold text-ink">Expected profit</p>
          <div className="mt-1.5 flex items-center gap-2">
            <p
              className={cn(
                'shrink-0 text-2xl leading-none font-bold tracking-tight',
                profit < 0 ? 'text-danger' : 'text-forest-700 dark:text-forest-300',
              )}
            >
              {money(profit)}
            </p>
            {onCost !== null ? (
              <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-forest-700 shadow-sm dark:bg-white/10 dark:text-forest-200">
                {oneDecimal(onCost)} on cost
              </span>
            ) : null}
            {sell > 0 ? (
              <div className="relative h-2 min-w-12 flex-1">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-stone-400/90 dark:bg-white/30"
                  style={{ width: profitShare > 0 ? `calc(${costShare}% - 3px)` : '100%' }}
                />
                {profitShare > 0 ? (
                  <div
                    className="absolute inset-y-0 right-0 rounded-full bg-forest-600"
                    style={{ width: `calc(${profitShare}% - 3px)` }}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-stone-400 dark:bg-white/40" />
              Cost {money(quoteCost)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-forest-600" />
              Profit {money(profit)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">Based on the approved quote, before tax.</p>
          <p
            className={cn(
              'mt-1.5 flex items-center gap-1.5 border-t border-forest-200/80 pt-1.5 text-[11px] dark:border-white/10',
              actualProfit !== null && actualProfit < 0 ? 'text-danger' : 'text-muted',
            )}
          >
            <Info className="size-3.5 shrink-0" />
            {actualProfit === null
              ? 'Actual profit: not available yet'
              : `Actual profit: ${money(actualProfit)}`}
          </p>
        </section>
      ) : null}

      {showJobCost && costSummary ? (
        <section className="rounded-2xl border border-line bg-white px-3.5 py-3 dark:border-white/10 dark:bg-white/5">
          <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
            <ClipboardList className="size-4 text-forest-700 dark:text-forest-300" />
            Job cost
          </p>
          <div className="mt-2 space-y-1.5">
            <CostRow
              icon={<CalendarDays className="size-3.5" />}
              label="Expected cost"
              value={money(costSummary.expected)}
            />
            <CostRow
              icon={<ClipboardList className="size-3.5" />}
              label="Actual cost"
              value={costSummary.recordedCount > 0 ? money(costSummary.actual) : '—'}
            />
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Full job cost from the quote. Partner payments are a share of this, not an extra cost.
          </p>
        </section>
      ) : null}

      {paymentsPending ? (
        <SummaryMetricsSkeleton client={showClient} partner={showPartnerPay} />
      ) : (
        <>
      {showClient ? (
        <section className="rounded-2xl border border-gold-300/70 bg-gold-50 px-3.5 py-3 dark:border-gold-400/25 dark:bg-gold-500/10">
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
              <Coins className="size-4 text-gold-700 dark:text-gold-300" />
              Client payments
            </p>
            <OpenTab onClick={() => onOpenPayments('client')} />
          </div>
          <div className="mt-2 flex items-center gap-2.5">
            <p className="shrink-0 text-sm text-ink">
              Received <span className="font-semibold">{money(received)}</span>
              <span className="text-muted"> / {money(contractValue)}</span>
            </p>
            <Track value={clientPercent} barClassName="bg-gold-400" className="bg-gold-200/80 dark:bg-white/10" />
            <span className="w-8 shrink-0 text-right text-xs font-semibold text-muted">
              {wholePercent(clientPercent)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-gold-100 px-3 py-1.5 dark:bg-gold-500/15">
            <span className="text-sm font-bold text-ink">Balance due</span>
            <span className="text-lg leading-none font-bold text-forest-700 dark:text-forest-300">
              {money(clientDue)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">Contract amount the client owes, separate from job cost.</p>
        </section>
      ) : null}

      {showPartnerPay ? (
        <section className="rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-3 dark:border-sky-400/25 dark:bg-sky-500/10">
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
              <Truck className="size-4 text-sky-700 dark:text-sky-300" />
              Partner payments
            </p>
            {hasPartners ? <OpenTab onClick={() => onOpenPayments('partner')} /> : null}
          </div>
          {hasPartners ? (
            <>
              <div className="mt-2 flex items-center gap-2.5">
                <p className="shrink-0 text-sm text-ink">
                  Paid <span className="font-semibold">{money(paid)}</span>
                  <span className="text-muted"> / {money(owed)}</span>
                </p>
                <Track value={partnerPercent} barClassName="bg-sky-500" className="bg-sky-200/80 dark:bg-white/10" />
                <span className="w-8 shrink-0 text-right text-xs font-semibold text-muted">
                  {wholePercent(partnerPercent)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 rounded-lg bg-sky-100/90 px-3 py-1.5 dark:bg-sky-500/15">
                <span className="text-sm font-bold text-ink">Balance to pay</span>
                <span className="text-lg leading-none font-bold text-forest-700 dark:text-forest-300">
                  {money(partnerDue)}
                </span>
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">No partners assigned</p>
          )}
          {hasPartners ? (
            <p className="mt-2 text-[11px] text-muted">
              Owed to subcontractors and designers on this job.
            </p>
          ) : null}
        </section>
      ) : null}
        </>
      )}

      {recurring && !designOnly ? (
        <Alert variant="info" persistent>
          {typeof recurringBilling?.amount === 'number' && recurringBilling.amount > 0 ? (
            <>
              Recurring maintenance: {money(recurringBilling.amount)}/month
              {recurringBilling.months ? ` for ${recurringBilling.months} months` : ''}. Service
              stages are not tracked. MRR rolls into location scorecards on the dashboard.
            </>
          ) : (
            <>
              Recurring maintenance does not track service stages. Set a monthly amount on the
              project to include it in dashboard MRR.
            </>
          )}
        </Alert>
      ) : null}

      <ul className="rounded-2xl bg-cream-100 px-3 py-1 dark:bg-white/5">
        <li className="flex items-center justify-between gap-3 py-1.5">
          <span className="inline-flex items-center gap-2 text-xs text-muted">
            <User className="size-3.5" />
            Client
          </span>
          <span className="text-xs font-semibold text-ink">{clientName}</span>
        </li>
        {designOnly ? null : (
          <li className="flex items-center justify-between gap-3 py-1.5">
            <span className="inline-flex items-center gap-2 text-xs text-muted">
              <FileSignature className="size-3.5" />
              Contract
            </span>
            {contract && canSeeContracts ? (
              <Link
                to={`/app/contracts/${contract._id}`}
                className="inline-flex items-center gap-1 rounded-full bg-forest-100 px-2 py-0.5 text-xs font-semibold text-forest-800 hover:underline dark:bg-forest-500/20 dark:text-forest-200"
              >
                {contract.contractNumber}
                <ExternalLink className="size-3" />
              </Link>
            ) : (
              <span className="text-xs font-semibold text-ink">{contract?.contractNumber ?? '—'}</span>
            )}
          </li>
        )}
        <li className="flex items-center justify-between gap-3 py-1.5">
          <span className="inline-flex items-center gap-2 text-xs text-muted">
            <Users className="size-3.5" />
            Project manager
          </span>
          <span className="text-right text-xs font-semibold text-ink">{manager}</span>
        </li>
        <li className="flex items-center justify-between gap-3 py-1.5">
          <span className="inline-flex items-center gap-2 text-xs text-muted">
            <Users className="size-3.5" />
            Designers
          </span>
          <span className="text-right text-xs font-semibold text-ink">{designers}</span>
        </li>
        {designOnly ? null : (
          <li className="flex items-center justify-between gap-3 py-1">
            <span className="inline-flex items-center gap-2 text-xs text-muted">
              <CircleDot className="size-3.5" />
              Project progress
            </span>
            <ProgressDonut value={progress} empty={progressEmpty} size={28} stroke={3} />
          </li>
        )}
      </ul>

      {!designOnly && closeout ? <p className="text-xs text-muted italic">{closeout}</p> : null}
    </div>
  )
}
