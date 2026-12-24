import { ArrowRight, BriefcaseBusiness, CalendarDays, ChartNoAxesColumnIncreasing, ClipboardList, Coins, Layers3, Megaphone, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { StoredMedia } from '../../components/files/StoredFile'
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable'
import { formatDate } from '../../lib/formatDate'
import { portalApi } from '../../services/portal.api'
import { useAuthStore } from '../../store/authStore'
import { money } from '../../types/contract'
import type { PortalHome, PortalProject } from '../../types/portal'
import { PortalBackLink, PortalMetric, PortalPaymentDonut, PortalProgress, PortalSection } from './PortalUI'

function ProjectTable({ projects }: { projects: PortalProject[] }) {
  const columns: DataTableColumn<PortalProject>[] = [
    { id: 'title', header: 'Project', className: 'min-w-[180px]', cell: (project) => <span className="font-semibold">{project.title}</span> },
    { id: 'contract', header: 'Contract no.', cell: (project) => project.contractNumber ?? '—' },
    { id: 'phase', header: 'Current phase', cell: (project) => project.currentPhase },
    { id: 'progress', header: 'Progress', className: 'min-w-[175px]', cell: (project) => <PortalProgress value={project.progressPercent} /> },
    { id: 'milestone', header: 'Next milestone', cell: (project) => project.nextMilestone?.name ?? 'Complete' },
    { id: 'date', header: 'Expected completion', cell: (project) => formatDate(project.targetCompletionDate) },
    { id: 'action', header: '', className: 'w-20', cell: (project) => <Link to={`/portal/projects/${project.id}`} className="portal-view-button" onClick={(event) => event.stopPropagation()}>View</Link> },
  ]
  return <DataTable className="portal-data-table" columns={columns} data={projects} getRowId={(project) => project.id} fit={false} emptyMessage="Your projects will appear here when work begins." />
}

export function PortalHomePage({ projectsOnly = false }: { projectsOnly?: boolean }) {
  const [home, setHome] = useState<PortalHome | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const firstName = useAuthStore((state) => state.user?.firstName)
  const currency = useAuthStore((state) => state.organization?.currency ?? 'USD')

  useEffect(() => {
    let active = true
    void portalApi.home().then((data) => { if (active) setHome(data) }).catch(() => { if (active) setError('We could not load your dashboard. Please refresh and try again.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  if (loading) return <div className="animate-pulse space-y-5"><div className="h-32 rounded-2xl bg-cream-200" /><div className="grid gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl bg-cream-200" />)}</div><div className="h-72 rounded-2xl bg-cream-200" /></div>
  if (error || !home) return <div role="alert" className="rounded-2xl border border-danger/20 bg-cream-50 p-6 text-danger">{error || 'Your portal is unavailable.'}</div>

  const active = home.projects.filter((project) => project.status === 'active')
  const averageProgress = active.length ? active.reduce((sum, project) => sum + project.progressPercent, 0) / active.length : 0
  const totals = home.payments.totals

  return <div className="space-y-3">
    <div>{projectsOnly ? <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-sm"><Link to="/portal" className="font-semibold text-green-700 hover:underline dark:text-forest-300">My dashboard</Link><span className="text-muted">›</span><span aria-current="page" className="text-muted">Your projects</span></nav> : null}<div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">{projectsOnly ? 'Your projects' : `Welcome back, ${firstName || home.greeting}.`}</h1><p className="mt-0.5 text-sm text-muted sm:text-base">{projectsOnly ? 'Follow the work your team is delivering.' : 'Here is where all your projects stand.'}</p></div>{projectsOnly ? <PortalBackLink to="/portal">Back to dashboard</PortalBackLink> : null}</div></div>
    {!projectsOnly ? <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <PortalMetric label="Active projects" value={active.length} icon={<Layers3 className="size-8" />} />
        <PortalMetric label="Average progress" value={`${Math.round(averageProgress)}%`} ring={averageProgress} />
        <PortalMetric label="Total contract value" value={money(totals.contractValue, currency)} icon={<BriefcaseBusiness className="size-8" />} />
        <PortalMetric label="Balance due" value={money(totals.outstanding, currency)} icon={<Wallet className="size-8" />} tone="gold" />
      </div>
      <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <PortalSection title="Progress by project" icon={<ChartNoAxesColumnIncreasing />} bodyClassName="justify-center">
          {home.projects.length ? <div className="divide-y divide-line/65">{home.projects.map((project) => <Link key={project.id} to={`/portal/projects/${project.id}`} className="grid items-center gap-3 py-3 first:pt-1 last:pb-1 hover:text-forest-700 dark:hover:text-forest-300 sm:grid-cols-[minmax(150px,250px)_1fr]"><span className="truncate text-sm font-medium sm:text-base">{project.title}</span><PortalProgress value={project.progressPercent} /></Link>)}</div> : <p className="py-5 text-sm text-muted">No project progress yet.</p>}
        </PortalSection>
        <PortalSection title="Payments" icon={<Coins />} className="portal-payment-panel" bodyClassName="justify-center">
          <div className="flex flex-col items-center justify-center gap-5 sm:flex-row xl:gap-8"><PortalPaymentDonut paid={totals.received} due={totals.outstanding} /><div className="w-full min-w-0 sm:max-w-[240px]"><div className="flex items-center justify-between gap-3 border-b border-line/70 py-3"><span className="flex items-center gap-2 text-sm"><i className="size-4 rounded-full bg-green-700" />Paid</span><strong className="text-sm tabular-nums">{money(totals.received, currency)}</strong></div><div className="flex items-center justify-between gap-3 py-3"><span className="flex items-center gap-2 text-sm"><i className="size-4 rounded-full bg-amber-400" />Balance due</span><strong className="text-sm tabular-nums">{money(totals.outstanding, currency)}</strong></div></div></div>
        </PortalSection>
      </div>
    </> : null}
    <PortalSection title={projectsOnly ? 'All projects' : 'Your projects'} icon={<ClipboardList />} bodyClassName="!p-0"><ProjectTable projects={home.projects} /></PortalSection>
    {!projectsOnly ? <div className="grid gap-3 lg:grid-cols-2">
      <PortalSection title="Upcoming milestones" icon={<CalendarDays />} ><div className="divide-y divide-line/65">{home.upcomingMilestones.length ? home.upcomingMilestones.map((item) => <Link key={item.id} to={`/portal/projects/${item.projectId}/progress`} className="flex items-center gap-4 py-2 first:pt-0 last:pb-0 hover:text-forest-700 dark:hover:text-forest-300"><span className="size-5 shrink-0 rounded-full border-2 border-brand bg-forest-50 dark:border-forest-300 dark:bg-cream-200" /><span className="min-w-0 flex-1 truncate text-sm"><strong>{item.name}</strong> <span className="text-muted">– {item.projectTitle}</span></span><span className="flex shrink-0 items-center gap-1.5 text-xs sm:text-sm"><CalendarDays className="size-4 text-muted" />{formatDate(item.dueDate)}</span></Link>) : <p className="py-4 text-sm text-muted">No upcoming milestones are scheduled.</p>}</div></PortalSection>
      <PortalSection title="Latest updates" icon={<Megaphone />} ><div className="divide-y divide-line/65">{home.latestUpdates.length ? home.latestUpdates.map((update) => <Link key={update.fileId} to={`/portal/projects/${update.projectId}/photos`} className="flex items-center gap-4 py-2 first:pt-0 last:pb-0"><StoredMedia portal preview fileId={update.fileId} alt={update.name} className="h-11 w-20 shrink-0 rounded-xl object-cover" /><span className="min-w-0 text-sm"><span className="block text-xs text-muted">{formatDate(update.uploadedAt)}</span><span className="mt-0.5 block font-medium">{update.stageName} · {update.projectTitle}</span></span><ArrowRight className="ml-auto size-4 shrink-0 text-forest-700 dark:text-forest-300" /></Link>) : <p className="py-4 text-sm text-muted">Project photos and updates will appear here.</p>}</div></PortalSection>
    </div> : null}
  </div>
}
