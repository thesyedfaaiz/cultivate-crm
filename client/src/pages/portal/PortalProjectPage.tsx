import { ArrowRight, BriefcaseBusiness, CalendarDays, FileText, Image as ImageIcon, Layers3, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { StoredFileLink, StoredMedia } from '../../components/files/StoredFile'
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable'
import { PhaseStepper, type PhaseStep } from '../../components/ui/charts'
import { formatDate } from '../../lib/formatDate'
import { portalApi } from '../../services/portal.api'
import { useAuthStore } from '../../store/authStore'
import { money } from '../../types/contract'
import type { PortalContract, PortalDocumentPage, PortalPayments, PortalProjectDetail, PortalTimelineService } from '../../types/portal'
import { PortalBackLink, PortalMetric, PortalProgress, PortalSection, PortalStatus } from './PortalUI'

const sectionLabels = {
  progress: 'Progress',
  photos: 'Photos & videos',
  documents: 'Documents',
  contract: 'Contract',
  payments: 'Payments',
} as const

function Empty({ children }: { children: React.ReactNode }) { return <p className="py-6 text-sm text-muted">{children}</p> }

function ProjectServices({ timeline, recurring }: { timeline: PortalTimelineService[]; recurring: boolean }) {
  const [expandedId, setExpandedId] = useState<string | null>(timeline[0]?.id ?? null)
  if (recurring) return <Empty>This is a recurring service. Your team will keep it moving on its scheduled cycle.</Empty>
  const columns: DataTableColumn<PortalTimelineService>[] = [
    { id: 'service', header: 'Service', className: 'min-w-[160px]', cell: (service) => <strong>{service.name}</strong> },
    { id: 'stage', header: 'Current stage', cell: (service) => service.stages.find((stage) => stage.status === 'in_progress' || stage.status === 'review')?.name ?? service.stages.find((stage) => stage.status !== 'done')?.name ?? 'Completed' },
    { id: 'status', header: 'Stage status', cell: (service) => <PortalStatus status={service.stages.every((stage) => stage.status === 'done') ? 'done' : service.stages.some((stage) => stage.status === 'in_progress' || stage.status === 'review') ? 'in_progress' : 'not_started'} /> },
    { id: 'progress', header: 'Progress', className: 'min-w-[145px]', cell: (service) => <PortalProgress value={service.progressPercent} /> },
    { id: 'date', header: 'Expected date', cell: (service) => formatDate(service.stages.find((stage) => stage.status !== 'done' && stage.dueDate)?.dueDate ?? service.stages.at(-1)?.dueDate) },
  ]
  return <DataTable className="portal-data-table portal-services-table" columns={columns} data={timeline} getRowId={(service) => service.id} fit={false} emptyMessage="Services and stages will appear when your team schedules them." expandedId={expandedId} onExpandedChange={(id) => setExpandedId(id)} renderExpanded={(service) => {
    const currentIndex = service.stages.findIndex((stage) => stage.status !== 'done')
    const steps: PhaseStep[] = service.stages.map((stage, index) => ({ id: stage.id, label: stage.name, status: stage.status === 'done' ? 'completed' : index === currentIndex ? 'current' : 'pending', detail: stage.dueDate ? formatDate(stage.dueDate) : undefined }))
    return <div className="px-1"><PhaseStepper steps={steps} /></div>
  }} />
}

function ProjectPayments({ payment, currency, projectPath, full = false }: { payment: PortalPayments['items'][number] | undefined; currency: string; projectPath: string; full?: boolean }) {
  return <PortalSection title="Payments" icon={<Wallet />} bodyClassName="!p-0">
    <div className="grid grid-cols-3 divide-x divide-line/70 px-4 py-2.5 text-center sm:px-5"><span><small className="block text-xs text-muted">Contract</small><strong className="mt-1 block text-base text-forest-800 dark:text-forest-200">{money(payment?.contractValue ?? 0, currency)}</strong></span><span><small className="block text-xs text-muted">Paid</small><strong className="mt-1 block text-base text-forest-800 dark:text-forest-200">{money(payment?.received ?? 0, currency)}</strong></span><span><small className="block text-xs text-muted">Balance due</small><strong className="mt-1 block text-base text-amber-700 dark:text-gold-300">{money(payment?.outstanding ?? 0, currency)}</strong></span></div>
    <div className="portal-payment-list mx-4 mb-2 overflow-hidden rounded-xl sm:mx-5"><div className="grid grid-cols-[1fr_1fr_1fr] gap-2 bg-forest-50 px-4 py-2 text-xs font-bold dark:bg-cream-200"><span>Payment</span><span>Amount</span><span>Status</span></div>{payment?.receipts.length ? (full ? payment.receipts : payment.receipts.slice(0, 3)).map((receipt) => <div key={receipt.id} className="grid grid-cols-[1fr_1fr_1fr] items-center gap-2 border-b border-line/60 px-4 py-2.5 text-xs last:border-0 sm:text-sm"><span>{formatDate(receipt.paidAt)}</span><span className="font-semibold tabular-nums">{money(receipt.amount, currency)}</span><PortalStatus status="paid" /></div>) : <p className="px-4 py-3 text-sm text-muted">No payments recorded yet.</p>}</div>
    {!full ? <Link to={`${projectPath}/payments`} className="mx-5 mb-2 inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline dark:text-forest-300">View all payments <ArrowRight className="size-3.5" /></Link> : null}
  </PortalSection>
}

function ProjectDocuments({ documents }: { documents: PortalDocumentPage }) {
  const files = [...documents.contractFiles.map((item) => ({ key: item.fileId, name: item.name, fileId: item.fileId, url: null as string | null })), ...documents.items.map((item) => ({ key: item.id, name: item.name, fileId: item.fileId, url: item.url }))]
  return <div className="divide-y divide-line/65">{files.length ? files.map((file) => <div key={file.key} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"><FileText className="size-5 shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>{file.fileId ? <StoredFileLink portal download fileId={file.fileId} name="Download" downloadName={file.name} /> : file.url ? <a href={file.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-forest-700 dark:text-forest-300">Open</a> : null}</div>) : <Empty>No documents have been added yet.</Empty>}</div>
}

export function PortalProjectPage() {
  const { projectId = '', '*': section = '' } = useParams()
  const [project, setProject] = useState<PortalProjectDetail | null>(null)
  const [timeline, setTimeline] = useState<PortalTimelineService[] | null>(null)
  const [contract, setContract] = useState<PortalContract | null>(null)
  const [documents, setDocuments] = useState<PortalDocumentPage | null>(null)
  const [payments, setPayments] = useState<PortalPayments | null>(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState<{ projectId: string; section?: string; message: string } | null>(null)
  const currency = useAuthStore((state) => state.organization?.currency ?? 'USD')
  const requestedDocumentPage = section === 'documents' ? page : 1

  useEffect(() => {
    let active = true
    void portalApi.project(projectId).then((data) => { if (active) { setTimeline(null); setContract(null); setDocuments(null); setPayments(null); setPage(1); setError(null); setProject(data) } }).catch(() => { if (active) setError({ projectId, message: 'This project is unavailable or outside your account.' }) })
    return () => { active = false }
  }, [projectId])
  useEffect(() => {
    if (!project || project.id !== projectId) return
    let active = true
    const overview = !section
    const needsTimeline = overview || section === 'progress'
    const needsDocuments = overview || section === 'documents'
    const needsContract = (overview || section === 'contract') && Boolean(project.contract)
    const needsPayments = overview || section === 'payments'
    void Promise.all([
      needsTimeline ? portalApi.timeline(project.id) : Promise.resolve(null),
      needsDocuments ? portalApi.documents(requestedDocumentPage, project.id) : Promise.resolve(null),
      needsPayments ? portalApi.payments() : Promise.resolve(null),
      needsContract && project.contract ? portalApi.contract(project.contract.id) : Promise.resolve(null),
    ]).then(([stages, docs, paid, agreement]) => {
      if (!active) return
      setError(null)
      if (needsTimeline) setTimeline(stages as PortalTimelineService[])
      if (needsDocuments) setDocuments(docs as PortalDocumentPage)
      if (needsPayments) setPayments(paid as PortalPayments)
      if (needsContract) setContract(agreement as PortalContract)
    }).catch(() => { if (active) setError({ projectId: project.id, section, message: 'Some project details could not be loaded. Please refresh.' }) })
    return () => { active = false }
  }, [project, projectId, requestedDocumentPage, section])

  if (error?.projectId === projectId && (error.section === undefined || error.section === section)) return <div role="alert" className="rounded-2xl border border-danger/20 bg-cream-50 p-6 text-danger">{error.message} <Link to={error.section ? `/portal/projects/${projectId}` : '/portal'} className="ml-2 font-semibold underline">{error.section ? 'Back to project' : 'My dashboard'}</Link></div>
  const overview = !section
  if (!project || project.id !== projectId || ((overview || section === 'progress') && !timeline) || ((overview || section === 'documents') && (!documents || documents.page !== requestedDocumentPage)) || ((overview || section === 'payments') && !payments) || ((overview || section === 'contract') && project.contract && !contract)) return <div className="animate-pulse space-y-3"><div className="h-20 rounded-2xl bg-cream-200" />{overview ? <div className="grid gap-3 md:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-24 rounded-2xl bg-cream-200" />)}</div> : null}<div className="h-52 rounded-2xl bg-cream-200" /></div>

  const base = `/portal/projects/${project.id}`
  const currentTimeline = timeline ?? []
  const currentDocuments: PortalDocumentPage = documents ?? { items: [], total: 0, page: 1, limit: 20, contractFiles: [] }
  const payment = payments?.items.find((item) => item.contractId === project.contract?.id)
  const approvedChanges = contract?.approvedChangeOrders.reduce((sum, order) => sum + order.value, 0) ?? 0
  const latestPhotos = [...project.photos].sort((a, b) => new Date(b.uploadedAt ?? 0).getTime() - new Date(a.uploadedAt ?? 0).getTime())
  const sectionLabel = sectionLabels[section as keyof typeof sectionLabels]

  if (section && !sectionLabel) return <Navigate to={base} replace />

  return <div className="space-y-3">
    <div><nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm"><Link to="/portal" className="font-semibold text-green-700 hover:underline dark:text-forest-300">My dashboard</Link><span className="text-muted">›</span>{section ? <><Link to={base} className="font-medium text-green-700 hover:underline dark:text-forest-300">{project.title}</Link><span className="text-muted">›</span><span aria-current="page" className="text-muted">{sectionLabel}</span></> : <span aria-current="page" className="text-muted">{project.title}</span>}</nav><div className="mt-2 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[28px]">{project.title}</h1><div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-muted"><span>Contract no. {project.contractNumber ?? '—'}</span><span className="hidden h-5 w-px bg-line sm:block" /><PortalStatus status={project.status === 'done' ? 'done' : project.scheduleStatus} /></div></div>{section ? <PortalBackLink to={base}>Back to project</PortalBackLink> : <div className="flex items-center gap-2 pb-1 text-sm"><CalendarDays className="size-5" />Expected completion: <strong>{formatDate(project.targetCompletionDate)}</strong></div>}</div></div>
    {!section ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <PortalMetric label="Overall progress" value={`${Math.round(project.progressPercent)}%`} ring={project.progressPercent} />
      <PortalMetric label="Current phase" value={<span className="text-[19px] text-forest-800 dark:text-forest-100">{project.currentPhase}</span>} icon={<Layers3 className="size-8" />} />
      <PortalMetric label="Next milestone" value={<span className="text-[18px] text-forest-800 dark:text-forest-100">{project.nextMilestone?.name ?? 'All complete'}</span>} detail={formatDate(project.nextMilestone?.dueDate)} icon={<CalendarDays className="size-8" />} />
      <Link to={`${base}/contract`} aria-label="View contract details" className="group relative block min-w-0 rounded-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"><PortalMetric label="Contract value" value={money(contract?.currentValue ?? project.contractValue ?? 0, currency)} detail={approvedChanges ? `Includes ${money(approvedChanges, currency)} in approved changes` : undefined} icon={<BriefcaseBusiness className="size-8" />} tone="gold" /><ArrowRight aria-hidden="true" className="absolute right-3 top-3 size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" /></Link>
    </div> : null}
    {section === 'progress' ? <PortalSection title="Services & stages" icon={<Layers3 />} bodyClassName="!p-0"><ProjectServices timeline={currentTimeline} recurring={project.recurring} /></PortalSection>
      : section === 'photos' ? <PortalSection title="Progress photos & videos" icon={<ImageIcon />}><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{latestPhotos.length ? latestPhotos.map((photo) => <div key={photo.fileId}><StoredMedia portal fileId={photo.fileId} alt={photo.name} className="aspect-[4/3] w-full rounded-xl object-cover" /><p className="mt-2 text-sm font-semibold">{photo.stageName}</p><p className="text-xs text-muted">{photo.serviceName} · {formatDate(photo.uploadedAt)}</p><StoredFileLink portal download fileId={photo.fileId} name="Download" downloadName={photo.name} /></div>) : <Empty>No photos or videos have been added yet.</Empty>}</div></PortalSection>
      : section === 'documents' ? <PortalSection title="Documents" icon={<FileText />}><ProjectDocuments documents={currentDocuments} />{currentDocuments.total > currentDocuments.limit ? <div className="mt-4 flex items-center justify-between text-sm"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="portal-view-button disabled:opacity-50">Previous</button><span>Page {page} of {Math.ceil(currentDocuments.total / currentDocuments.limit)}</span><button disabled={page * currentDocuments.limit >= currentDocuments.total} onClick={() => setPage((value) => value + 1)} className="portal-view-button disabled:opacity-50">Next</button></div> : null}</PortalSection>
      : section === 'contract' ? <div className="grid gap-3 lg:grid-cols-2"><PortalSection title="Contract" icon={<BriefcaseBusiness />}><div className="space-y-3 text-sm"><p className="flex justify-between"><span>Original value</span><strong>{money(contract?.originalValue ?? 0, currency)}</strong></p><p className="flex justify-between"><span>Approved changes</span><strong>{money(approvedChanges, currency)}</strong></p><p className="flex justify-between border-t border-line pt-3"><span>Current value</span><strong>{money(contract?.currentValue ?? 0, currency)}</strong></p>{contract?.files.map((file) => <div key={file.fileId} className="border-t border-line pt-3"><StoredFileLink portal download fileId={file.fileId} name={file.name} /></div>)}{contract?.externalFileUrl ? <a href={contract.externalFileUrl} target="_blank" rel="noopener noreferrer" className="text-forest-700 underline dark:text-forest-300">Open contract file</a> : null}</div></PortalSection><PortalSection title="Approved change orders" icon={<Layers3 />}><div className="divide-y divide-line">{contract?.approvedChangeOrders.length ? contract.approvedChangeOrders.map((order) => <div key={order.id} className="flex justify-between gap-4 py-3 text-sm"><span>{order.description}<small className="block text-muted">Approved {formatDate(order.approvedAt)}</small></span><strong>{money(order.value, currency)}</strong></div>) : <Empty>No approved changes.</Empty>}</div></PortalSection></div>
      : section === 'payments' ? <ProjectPayments payment={payment} currency={currency} projectPath={base} full />
      : <>
        <div className="grid min-w-0 items-start gap-3 xl:grid-cols-[1.7fr_1fr]"><PortalSection title="Services & stages" icon={<Layers3 />} actions={<Link to={`${base}/progress`} className="inline-flex items-center gap-1 text-sm font-semibold text-green-700 hover:underline dark:text-forest-300">View progress <ArrowRight className="size-4" /></Link>} className="min-w-0" bodyClassName="!p-0"><ProjectServices timeline={currentTimeline} recurring={project.recurring} /></PortalSection><ProjectPayments payment={payment} currency={currency} projectPath={base} /></div>
        <div className="grid gap-3 lg:grid-cols-2"><PortalSection title="Latest photos" icon={<ImageIcon />} actions={<Link to={`${base}/photos`} className="inline-flex items-center gap-1 text-sm font-semibold text-green-700 hover:underline dark:text-forest-300">View all <ArrowRight className="size-4" /></Link>}><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{latestPhotos.length ? latestPhotos.slice(0, 4).map((photo) => <Link key={photo.fileId} to={`${base}/photos`} className="min-w-0"><StoredMedia portal preview fileId={photo.fileId} alt={photo.name} className="aspect-[1.5] w-full rounded-xl object-cover" /><span className="mt-1.5 flex items-center gap-1 text-xs text-muted"><CalendarDays className="size-3.5" />{formatDate(photo.uploadedAt)}</span></Link>) : <Empty>No photos yet.</Empty>}</div></PortalSection><PortalSection title="Documents" icon={<FileText />} actions={<Link to={`${base}/documents`} className="text-sm font-semibold text-green-700 hover:underline dark:text-forest-300">View all</Link>}><ProjectDocuments documents={{ ...currentDocuments, items: currentDocuments.items.slice(0, 3), contractFiles: currentDocuments.contractFiles.slice(0, 3) }} /></PortalSection></div>
        {project.warranty ? <PortalSection title="Warranty" icon={<BriefcaseBusiness />}><p className="text-sm">{formatDate(project.warranty.startDate)} to {formatDate(project.warranty.endDate)}</p><p className="mt-2 text-sm text-muted">{project.warranty.terms}</p></PortalSection> : null}
      </>}
  </div>
}
