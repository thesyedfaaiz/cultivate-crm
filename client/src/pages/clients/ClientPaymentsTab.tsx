import { DollarSign, FolderKanban, FileSignature, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  EmptyState,
  ListSkeleton,
  PageKpis,
  ProgressBar,
  Stack,
  TrimmedDescription,
} from '../../components/ui'
import type { usePagedList } from '../../hooks/usePagedList'
import { money } from '../../types/quote'
import type { PaymentProjectCard, PaymentRecord } from '../../types/payment'
import type { PaymentPage } from '../../services/payments.types'

function paidPercent(card: PaymentProjectCard) {
  if (card.currentValue <= 0) return 0
  return Math.min(100, Math.round((card.received / card.currentValue) * 100))
}

function statusTone(balance: number) {
  if (balance <= 0.004) return 'success' as const
  return 'warning' as const
}

export function ClientPaymentsTab({
  payments,
}: {
  clientId: string
  canRecord: boolean
  payments: ReturnType<typeof usePagedList<PaymentRecord, PaymentPage>>
}) {
  const navigate = useNavigate()
  const summary = payments.result.summary
  const cards = summary?.projects ?? []

  return (
    <Stack className="gap-4">
      <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
        <Wallet className="size-5" />
        <div>
          <h3 className="text-base font-bold text-ink">Payment overview</h3>
          <p className="text-sm text-muted">
            Client payments against contracts (not job cost). Open a project to record or void —
            amounts are not edited in place.
          </p>
        </div>
      </div>

      <PageKpis
        loading={payments.initialLoading}
        items={[
          {
            id: 'received',
            label: 'Received',
            value: money(summary?.received ?? 0),
            icon: <DollarSign className="size-5" />,
            tone: 'forest',
          },
          {
            id: 'outstanding',
            label: 'Outstanding',
            value: money(summary?.outstanding ?? 0),
            hint: 'Still unpaid across payable contracts',
            icon: <Wallet className="size-5" />,
            tone: 'gold',
          },
        ]}
      />

      {payments.error ? <Alert variant="error">{payments.error}</Alert> : null}

      {payments.initialLoading ? (
        <ListSkeleton rows={2} />
      ) : cards.length === 0 ? (
        <EmptyState compact>
          Payments appear after this client has a signed, active, or completed contract.
        </EmptyState>
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const pct = paidPercent(card)
          const hasProject = Boolean(card.projectId)
          return (
            <button
              key={`${card.contractId}-${card.projectId ?? 'none'}`}
              type="button"
              disabled={!hasProject}
              onClick={() => {
                if (!card.projectId) return
                navigate(`/app/projects/${card.projectId}?tab=payments`)
              }}
              className="cultivate-glass rounded-2xl p-4 text-left transition enabled:hover:border-forest-400/50 enabled:hover:bg-forest-500/5 disabled:cursor-default disabled:opacity-80"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                    {hasProject ? (
                      <>
                        <FolderKanban className="size-3.5" />
                        Project
                      </>
                    ) : (
                      <>
                        <FileSignature className="size-3.5" />
                        Contract only
                      </>
                    )}
                  </div>
                  <TrimmedDescription
                    className="mt-0 text-base font-bold text-ink"
                    text={
                      hasProject
                        ? card.projectTitle || card.projectNumber || 'Project'
                        : card.contractNumber || card.title || 'Contract'
                    }
                  />
                  <TrimmedDescription
                    className="mt-1 text-xs"
                    text={
                      hasProject
                        ? `${card.projectNumber ?? ''} · ${card.contractNumber}`.replace(/^ · /, '')
                        : card.title || card.contractNumber
                    }
                  />
                </div>
                <Badge variant={statusTone(card.balance)}>
                  {card.balance <= 0.004 ? 'Paid' : 'Due'}
                </Badge>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted">Received</span>
                  <strong className="tabular-nums text-ink">
                    {money(card.received)}
                    <span className="font-normal text-muted"> / {money(card.currentValue)}</span>
                  </strong>
                </div>
                <ProgressBar value={pct} size="xs" tone={card.balance <= 0.004 ? 'forest' : 'orange'} />
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted">Balance</span>
                  <strong className="tabular-nums text-ink">{money(Math.max(0, card.balance))}</strong>
                </div>
              </div>

              {!hasProject ? (
                <p className="mt-3 text-xs text-muted">
                  Start a project from this contract to record payments there.
                </p>
              ) : (
                <p className="mt-3 text-xs font-medium text-forest-700 dark:text-forest-300">
                  Open project payments →
                </p>
              )}
            </button>
          )
        })}
      </div>
    </Stack>
  )
}
