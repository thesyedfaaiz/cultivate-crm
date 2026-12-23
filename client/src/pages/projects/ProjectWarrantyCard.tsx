import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button, Field, Input, SectionCard, Textarea } from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { projectsService } from '../../services/projects'
import type { ProjectRecord, ProjectWarranty } from '../../types/project'

function dateInput(value?: string) {
  return value ? value.slice(0, 10) : ''
}

function warrantyDirty(current: ProjectWarranty, baseline: ProjectWarranty) {
  return (
    current.startDate !== baseline.startDate ||
    current.endDate !== baseline.endDate ||
    (current.terms ?? '') !== (baseline.terms ?? '')
  )
}

export function ProjectWarrantyCard({
  projectId,
  projectStatus,
  warranty,
  canManage,
  onSaved,
}: {
  projectId: string
  projectStatus: ProjectRecord['status']
  warranty?: ProjectWarranty
  canManage: boolean
  onSaved: (project: ProjectRecord) => void
}) {
  const baseline = useMemo(
    () => ({
      startDate: dateInput(warranty?.startDate),
      endDate: dateInput(warranty?.endDate),
      terms: warranty?.terms ?? '',
    }),
    [warranty?.endDate, warranty?.startDate, warranty?.terms],
  )

  const [startDate, setStartDate] = useState(baseline.startDate)
  const [endDate, setEndDate] = useState(baseline.endDate)
  const [terms, setTerms] = useState(baseline.terms)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setStartDate(baseline.startDate)
    setEndDate(baseline.endDate)
    setTerms(baseline.terms)
  }, [baseline])

  const draft: ProjectWarranty = { startDate, endDate, terms }
  const dirty = warrantyDirty(draft, baseline)
  const readOnly = projectStatus === 'done' ? !canManage : !canManage

  const endLabel = useMemo(() => {
    if (!endDate) return null
    const end = new Date(`${endDate}T12:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    end.setHours(0, 0, 0, 0)
    if (end < today) return 'Warranty ended'
    const days = Math.ceil((end.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
    if (days <= 30) return `Ends in ${days} day${days === 1 ? '' : 's'}`
    return null
  }, [endDate])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (readOnly || !dirty) return
    setSaving(true)
    setError('')
    try {
      const saved = await projectsService.update(projectId, {
        warranty: {
          startDate: startDate || null,
          endDate: endDate || null,
          terms: terms.trim() || null,
        },
      })
      onSaved(saved)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const hasData = Boolean(startDate || endDate || terms.trim())
  if (!canManage && !hasData) return null

  return (
    <SectionCard
      icon={<ShieldCheck />}
      title="Warranty"
      description={
        projectStatus === 'done'
          ? 'Coverage dates and terms. Clients can receive renewal reminders before the end date.'
          : 'Set warranty before or after close-out. Renewal reminders run when the project is complete.'
      }
      actions={
        endLabel ? (
          <span className="text-xs font-semibold text-gold-800 dark:text-gold-200">{endLabel}</span>
        ) : null
      }
    >
      <form className="space-y-3" onSubmit={(event) => void save(event)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start date" htmlFor="warranty-start">
            <Input
              id="warranty-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              disabled={readOnly}
            />
          </Field>
          <Field label="End date" htmlFor="warranty-end">
            <Input
              id="warranty-end"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              disabled={readOnly}
            />
          </Field>
        </div>
        <Field label="Terms" htmlFor="warranty-terms">
          <Textarea
            id="warranty-terms"
            rows={3}
            value={terms}
            onChange={(event) => setTerms(event.target.value)}
            disabled={readOnly}
            placeholder="What is covered, exclusions, how to request service…"
          />
        </Field>
        {error ? <p className="text-sm text-crimson-600 dark:text-crimson-400">{error}</p> : null}
        {canManage ? (
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save warranty'}
          </Button>
        ) : null}
      </form>
    </SectionCard>
  )
}