import type { ReactNode } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, SectionCard } from '../../components/ui'
import { ProgressBar, ProgressDonut } from '../../components/ui/charts'
import { cn } from '../../lib/cn'

export function PortalSection({ title, icon, actions, children, className, bodyClassName }: { title: string; icon: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return <SectionCard title={title} icon={<span className="portal-section-icon">{icon}</span>} actions={actions} className={cn('portal-section', className)} bodyClassName={cn('!pt-0', bodyClassName)}>{children}</SectionCard>
}

export function PortalBackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-cream-50 px-3 py-2 text-sm font-semibold text-forest-700 transition hover:border-forest-300 hover:bg-forest-50 dark:text-forest-300 dark:hover:bg-cream-200"><ArrowLeft className="size-4" />{children}</Link>
}

export function PortalMetric({ label, value, icon, tone = 'green', detail, ring }: { label: string; value: ReactNode; icon?: ReactNode; tone?: 'green' | 'gold'; detail?: ReactNode; ring?: number }) {
  return <Card className="portal-metric flex min-h-[94px] items-center gap-4 px-4 py-2.5">
    {ring !== undefined ? <ProgressDonut value={ring} size={68} stroke={7} className="portal-ring" /> : <span className={cn('portal-metric-icon grid size-[54px] shrink-0 place-items-center rounded-2xl [&_svg]:size-7', tone === 'gold' ? 'bg-amber-50 text-amber-700 dark:bg-cream-200 dark:text-gold-300' : 'bg-forest-50 text-green-700 dark:bg-cream-200 dark:text-forest-300')}>{icon}</span>}
    <span className="min-w-0"><span className="block text-sm leading-tight text-ink">{label}</span><strong className={cn('mt-1 block truncate text-[25px] font-extrabold leading-tight tracking-tight', tone === 'gold' ? 'text-amber-700 dark:text-gold-300' : 'text-forest-950 dark:text-forest-100')}>{value}</strong>{detail ? <span className="mt-0.5 block text-xs text-muted">{detail}</span> : null}</span>
  </Card>
}

export function PortalProgress({ value, className }: { value: number; className?: string }) {
  return <div className={cn('flex min-w-0 items-center gap-3', className)}><ProgressBar value={value} size="lg" trackClassName="!bg-gray-200 dark:!bg-cream-300" /><strong className="w-11 shrink-0 text-right text-sm tabular-nums">{Math.round(value)}%</strong></div>
}

export function PortalPaymentDonut({ paid, due }: { paid: number; due: number }) {
  const total = Math.max(0, paid) + Math.max(0, due)
  const percent = total ? Math.min(100, Math.max(0, paid / total * 100)) : 0
  const radius = 67
  const circumference = 2 * Math.PI * radius
  const paidLength = circumference * percent / 100
  const dueLength = circumference - paidLength
  return <div className="relative size-[138px] shrink-0" role="img" aria-label={`${Math.round(percent)} percent paid`}>
    <svg viewBox="0 0 158 158" className="size-full -rotate-90" aria-hidden="true"><defs><linearGradient id="portal-paid-gradient" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="var(--color-success)" /><stop offset="1" stopColor="var(--color-brand)" /></linearGradient></defs><circle cx="79" cy="79" r={radius} fill="none" stroke="var(--color-cream-300)" strokeWidth="21" />{total > 0 ? <><circle cx="79" cy="79" r={radius} fill="none" stroke="url(#portal-paid-gradient)" strokeWidth="21" strokeDasharray={`${paidLength} ${dueLength}`} /><circle cx="79" cy="79" r={radius} fill="none" stroke="var(--color-gold-400)" strokeWidth="21" strokeDasharray={`${dueLength} ${paidLength}`} strokeDashoffset={-paidLength} /></> : null}</svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center"><strong className="text-2xl font-extrabold leading-none">{Math.round(percent)}%</strong><span className="mt-1 text-sm">paid</span></div>
  </div>
}

export function PortalStatus({ status }: { status: string }) {
  const isGood = status === 'on_track' || status === 'done' || status === 'paid'
  const isWarning = status === 'at_risk' || status === 'delayed' || status === 'due'
  const Icon = isGood ? CheckCircle2 : isWarning ? AlertTriangle : Clock3
  const label = status === 'on_track' ? 'On track' : status === 'at_risk' ? 'Attention' : status === 'delayed' ? 'Delayed' : status === 'done' ? 'Done' : status === 'in_progress' ? 'In progress' : status === 'not_started' ? 'Upcoming' : status.replaceAll('_', ' ')
  return <span className={cn('inline-flex w-max items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold capitalize whitespace-nowrap', isGood ? 'bg-green-50 text-green-800 dark:bg-green-800/25 dark:text-green-200' : isWarning ? 'bg-amber-50 text-amber-800 dark:bg-amber-800/25 dark:text-amber-200' : 'bg-blue-50 text-blue-700 dark:bg-blue-800/25 dark:text-blue-200')}><Icon className="size-4" />{label}</span>
}
