import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, Field, Input, SectionCard, Textarea } from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { projectsService } from '../../services/projects'
import type { ProjectRecord, RecurringBilling } from '../../types/project'
import { money } from '../../types/contract'

function dateInput(value?: string) {
  return value ? value.slice(0, 10) : ''
}

function baselineFrom(billing?: RecurringBilling) {
  return {
    startDate: dateInput(billing?.startDate),
    months: billing?.months !== undefined ? String(billing.months) : '',
    amount: billing?.amount !== undefined ? String(billing.amount) : '',
    scope: billing?.scope ?? '',
  }
}

export function ProjectRecurringBillingCard({
  projectId,
  projectStatus,
  recurringBilling,
  canManage,
  onSaved,
}: {
  projectId: string
  projectStatus: ProjectRecord['status']
  recurringBilling?: RecurringBilling
  canManage: boolean
  onSaved: (project: ProjectRecord) => void
}) {
  const baseline = useMemo(() => baselineFrom(recurringBilling), [recurringBilling])
  const [startDate, setStartDate] = useState(baseline.startDate)
  const [months, setMonths] = useState(baseline.months)
  const [amount, setAmount] = useState(baseline.amount)
  const [scope, setScope] = useState(baseline.scope)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setStartDate(baseline.startDate)
    setMonths(baseline.months)
    setAmount(baseline.amount)
    setScope(baseline.scope)
  }, [baseline])

  const dirty =
    startDate !== baseline.startDate ||
    months !== baseline.months ||
    amount !== baseline.amount ||
    scope !== baseline.scope

  const readOnly = projectStatus === 'done' || !canManage
  const monthlyAmount = Number(amount)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (readOnly || !dirty) return
    setSaving(true)
    setError('')
    try {
      const saved = await projectsService.update(projectId, {
        recurringBilling: {
          enabled: true,
          startDate: startDate || null,
          months: months.trim() ? Number(months) : null,
          amount: amount.trim() ? Number(amount) : null,
          scope: scope.trim() || null,
        },
      })
      onSaved(saved)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      icon={<RefreshCw />}
      title="Recurring billing"
      description="Monthly amount counts toward branch MRR on the dashboard scorecard."
      actions={
        monthlyAmount > 0 ? (
          <span className="text-sm font-bold tabular-nums text-forest-700 dark:text-forest-300">
            {money(monthlyAmount)}/mo
          </span>
        ) : null
      }
    >
      <form className="space-y-3" onSubmit={(event) => void save(event)}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Start date" htmlFor="recurring-start">
            <Input
              id="recurring-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="Monthly amount" htmlFor="recurring-amount">
            <Input
              id="recurring-amount"
              type="number"
              min={0}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="Term (months)" htmlFor="recurring-months">
            <Input
              id="recurring-months"
              type="number"
              min={1}
              max={120}
              value={months}
              onChange={(event) => setMonths(event.target.value)}
              disabled={readOnly}
              placeholder="Open-ended"
            />
          </Field>
        </div>
        <Field label="Scope" htmlFor="recurring-scope">
          <Textarea
            id="recurring-scope"
            rows={2}
            value={scope}
            onChange={(event) => setScope(event.target.value)}
            disabled={readOnly}
            placeholder="What is included each month…"
          />
        </Field>
        {error ? <p className="text-sm text-crimson-600 dark:text-crimson-400">{error}</p> : null}
        {canManage && projectStatus !== 'done' ? (
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save recurring billing'}
          </Button>
        ) : null}
      </form>
    </SectionCard>
  )
}