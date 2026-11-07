import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  Select,
  Stack,
  Textarea,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  PROJECT_STATUS_OPTIONS,
  PROJECT_TYPE_OPTIONS,
  STAGE_STATUS_OPTIONS,
  money,
  openPunchCount,
  projectClientName,
  projectContractLabel,
  projectUserName,
  stageProgress,
  type ProjectRecord,
  type ProjectStatus,
  type ProjectType,
  type PunchItem,
  type StageStatus,
  type ProjectStage,
} from '../../types/project'

function statusVariant(status: ProjectRecord['status']) {
  switch (status) {
    case 'active':
      return 'success' as const
    case 'on_hold':
      return 'warning' as const
    case 'done':
      return 'muted' as const
    default:
      return 'forest' as const
  }
}

function stageVariant(status: StageStatus) {
  switch (status) {
    case 'done':
      return 'success' as const
    case 'in_progress':
      return 'forest' as const
    default:
      return 'muted' as const
  }
}

export function ProjectDetailPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('projects.manage')
  const canStages = hasPermission('stages.manage')

  const [project, setProject] = useState<ProjectRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')

  const [title, setTitle] = useState('')
  const [projectType, setProjectType] = useState<ProjectType>('landscape')
  const [status, setStatus] = useState<ProjectStatus>('active')
  const [notes, setNotes] = useState('')
  const [startDate, setStartDate] = useState('')
  const [targetCompletionDate, setTargetCompletionDate] = useState('')

  const [stageOpen, setStageOpen] = useState(false)
  const [stageForm, setStageForm] = useState({ name: '', dueDate: '' })
  const [punchOpen, setPunchOpen] = useState(false)
  const [punchForm, setPunchForm] = useState({ description: '' })

  async function load() {
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}`,
      )
      const next = data.data
      setProject(next)
      setTitle(next.title)
      setProjectType(next.projectType)
      setStatus(next.status === 'done' ? 'done' : next.status)
      setNotes(next.notes ?? '')
      setStartDate(next.startDate ? next.startDate.slice(0, 10) : '')
      setTargetCompletionDate(
        next.targetCompletionDate ? next.targetCompletionDate.slice(0, 10) : '',
      )
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
      setProject(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [projectId])

  const sortedStages = useMemo(() => {
    if (!project) return []
    return [...project.stages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  }, [project])

  const contractId = !project
    ? undefined
    : typeof project.contractId === 'string'
      ? project.contractId
      : project.contractId._id

  async function saveProject(event: FormEvent) {
    event.preventDefault()
    if (!canManage || !project || project.status === 'done') return
    setSaving(true)
    setError('')
    try {
      const { data } = await api.patch<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}`,
        {
          title,
          projectType,
          status: status === 'done' ? undefined : status,
          notes,
          startDate: startDate || null,
          targetCompletionDate: targetCompletionDate || null,
        },
      )
      setProject(data.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function addStage(event: FormEvent) {
    event.preventDefault()
    setModalError('')
    setSaving(true)
    try {
      const { data } = await api.post<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/stages`,
        {
          name: stageForm.name,
          dueDate: stageForm.dueDate || undefined,
        },
      )
      setProject(data.data)
      setStageOpen(false)
      setStageForm({ name: '', dueDate: '' })
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function updateStage(stageId: string, patch: Partial<{ status: StageStatus; progressPercent: number }>) {
    setSaving(true)
    setError('')
    try {
      const { data } = await api.patch<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/stages/${stageId}`,
        patch,
      )
      setProject(data.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function removeStage(stageId: string) {
    setSaving(true)
    setError('')
    try {
      const { data } = await api.delete<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/stages/${stageId}`,
      )
      setProject(data.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function addPunch(event: FormEvent) {
    event.preventDefault()
    setModalError('')
    setSaving(true)
    try {
      const { data } = await api.post<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/punch-list`,
        { description: punchForm.description },
      )
      setProject(data.data)
      setPunchOpen(false)
      setPunchForm({ description: '' })
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function markPunchDone(itemId: string) {
    setSaving(true)
    setError('')
    try {
      const { data } = await api.patch<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/punch-list/${itemId}`,
        { status: 'done' },
      )
      setProject(data.data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function closeProject() {
    if (!canManage) return
    setSaving(true)
    setError('')
    try {
      const { data } = await api.post<{ success: boolean; data: ProjectRecord }>(
        `/projects/${projectId}/close`,
      )
      setProject(data.data)
      setStatus('done')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const stageColumns: Array<DataTableColumn<ProjectStage>> = [
    {
      id: 'name',
      header: 'Stage',
      cell: (stage) => (
        <div>
          <strong>{stage.name}</strong>
          {stage.dueDate ? (
            <div className="text-sm text-muted">Due {stage.dueDate.slice(0, 10)}</div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-40',
      cell: (stage) =>
        canStages && project?.status !== 'done' ? (
          <Select
            value={stage.status}
            onChange={(event) =>
              void updateStage(stage._id, { status: event.target.value as StageStatus })
            }
            onClick={(event) => event.stopPropagation()}
          >
            {STAGE_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        ) : (
          <Badge variant={stageVariant(stage.status)}>
            {STAGE_STATUS_OPTIONS.find((item) => item.value === stage.status)?.label}
          </Badge>
        ),
    },
    {
      id: 'progress',
      header: 'Progress',
      className: 'w-44',
      cell: (stage) => <ProgressBar value={stage.progressPercent} size="sm" />,
    },
    {
      id: 'actions',
      header: '',
      className: 'w-16',
      cell: (stage) =>
        canStages && project?.status !== 'done' ? (
          <IconButton
            aria-label="Remove stage"
            tone="danger"
            onClick={(event) => {
              event.stopPropagation()
              void removeStage(stage._id)
            }}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        ) : null,
    },
  ]

  const punchColumns: Array<DataTableColumn<PunchItem>> = [
    {
      id: 'description',
      header: 'Item',
      cell: (item) => item.description,
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (item) => (
        <Badge variant={item.status === 'done' ? 'success' : 'warning'}>
          {item.status === 'done' ? 'Done' : 'Open'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      className: 'w-32',
      cell: (item) =>
        item.status !== 'done' && canManage && project?.status !== 'done' ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={(event) => {
              event.stopPropagation()
              void markPunchDone(item._id)
            }}
          >
            Mark done
          </Button>
        ) : null,
    },
  ]

  if (loading) {
    return <PageHeader title="Project" description="Loading…" />
  }

  if (!project) {
    return (
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.projects, crumb.here('Not found')]}
        title="Project not found"
        description={error || 'This project may have been archived.'}
      />
    )
  }

  const progress = stageProgress(project)
  const openPunch = openPunchCount(project)
  const canClose =
    canManage &&
    project.status !== 'done' &&
    (project.recurringBilling?.enabled ||
      (project.stages.length > 0 && project.stages.every((stage) => stage.status === 'done'))) &&
    openPunch === 0

  return (
    <Stack className="gap-5">
      <div>
        <PageHeader
          breadcrumbs={[crumb.crm, crumb.projects, crumb.here(project.projectNumber)]}
          title={project.title}
          description={`${projectClientName(project)} · from ${projectContractLabel(project)}`}
          actions={
            <div className="flex flex-wrap gap-2">
              {contractId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate(`/app/contracts/${contractId}`)}
                >
                  View contract
                </Button>
              ) : null}
              {canManage && project.status !== 'done' ? (
                <Button type="button" variant="secondary" disabled={!canClose || saving} onClick={() => void closeProject()}>
                  <CheckCircle2 className="size-4" />
                  Close project
                </Button>
              ) : null}
            </div>
          }
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant={statusVariant(project.status)}>
            {PROJECT_STATUS_OPTIONS.find((item) => item.value === project.status)?.label}
          </Badge>
          <Badge variant="forest">{project.projectNumber}</Badge>
          <Badge variant="gold">Budget {money(project.budget)}</Badge>
          <Badge variant="muted">Progress {progress}%</Badge>
          {openPunch > 0 ? <Badge variant="warning">{openPunch} punch open</Badge> : null}
        </div>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Panel>
          <form className="space-y-4" onSubmit={saveProject}>
            <h3 className="text-base font-bold">Project details</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title" htmlFor="project-title" requiredMark>
                <Input
                  id="project-title"
                  required
                  value={title}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </Field>
              <Field label="Type" htmlFor="project-type">
                <Select
                  id="project-type"
                  value={projectType}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setProjectType(event.target.value as ProjectType)}
                >
                  {PROJECT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status" htmlFor="project-status">
                <Select
                  id="project-status"
                  value={status === 'done' ? 'done' : status}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setStatus(event.target.value as ProjectStatus)}
                >
                  {PROJECT_STATUS_OPTIONS.filter((option) => option.value !== 'done').map(
                    (option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ),
                  )}
                  {project.status === 'done' ? <option value="done">Done</option> : null}
                </Select>
              </Field>
              <Field label="Budget (from quote cost)" htmlFor="project-budget">
                <Input id="project-budget" value={money(project.budget)} disabled />
              </Field>
              <Field label="Start date" htmlFor="project-start">
                <Input
                  id="project-start"
                  type="date"
                  value={startDate}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              </Field>
              <Field label="Target completion" htmlFor="project-target">
                <Input
                  id="project-target"
                  type="date"
                  value={targetCompletionDate}
                  disabled={!canManage || project.status === 'done'}
                  onChange={(event) => setTargetCompletionDate(event.target.value)}
                />
              </Field>
            </div>
            <Field label="Notes" htmlFor="project-notes">
              <Textarea
                id="project-notes"
                value={notes}
                disabled={!canManage || project.status === 'done'}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
            {canManage && project.status !== 'done' ? (
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save project'}
              </Button>
            ) : null}
          </form>
        </Panel>

        <Panel className="space-y-4">
          <h3 className="text-base font-bold">Summary</h3>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Client</dt>
              <dd className="font-semibold">{projectClientName(project)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Contract</dt>
              <dd className="font-semibold">{projectContractLabel(project)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Supervisor</dt>
              <dd className="font-semibold">{projectUserName(project.siteSupervisorUserId)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Project manager</dt>
              <dd className="font-semibold">{projectUserName(project.projectManagerUserId)}</dd>
            </div>
            <div>
              <div className="mb-1.5 flex justify-between gap-3">
                <dt className="text-muted">Stage progress</dt>
                <dd className="font-semibold">{progress}%</dd>
              </div>
              <ProgressBar value={progress} empty={project.stages.length === 0} />
            </div>
            {project.recurringBilling?.enabled ? (
              <Alert variant="info">
                Recurring maintenance is on — stages are skipped; billing alerts come later.
              </Alert>
            ) : null}
            {!canClose && project.status !== 'done' ? (
              <p className="text-xs text-muted">
                Close-out requires all stages done and an empty punch list.
              </p>
            ) : null}
          </dl>
        </Panel>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold">Stages</h3>
          {canStages && project.status !== 'done' && !project.recurringBilling?.enabled ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setStageOpen(true)}>
              <Plus className="size-4" />
              Add stage
            </Button>
          ) : null}
        </div>
        <DataTable
          columns={stageColumns}
          data={sortedStages}
          getRowId={(stage) => stage._id}
          emptyMessage={
            project.recurringBilling?.enabled
              ? 'Recurring maintenance projects do not use stages.'
              : 'No stages yet. Add custom stages for this project.'
          }
        />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold">Punch list</h3>
          {canManage && project.status !== 'done' ? (
            <Button type="button" size="sm" variant="outline" onClick={() => setPunchOpen(true)}>
              <Plus className="size-4" />
              Add punch item
            </Button>
          ) : null}
        </div>
        <DataTable
          columns={punchColumns}
          data={project.punchList ?? []}
          getRowId={(item) => item._id}
          emptyMessage="Punch list is clear. Add final fix items before hand-over."
        />
      </div>

      <Modal
        open={stageOpen}
        onClose={() => setStageOpen(false)}
        title="Add stage"
        description="Stages are custom per project — nothing is locked."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setStageOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-stage-form" disabled={saving}>
              Add stage
            </Button>
          </>
        }
      >
        <form id="add-stage-form" className="space-y-3" onSubmit={addStage}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field label="Stage name" htmlFor="stage-name" requiredMark>
            <Input
              id="stage-name"
              required
              value={stageForm.name}
              onChange={(event) => setStageForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Site prep"
            />
          </Field>
          <Field label="Due date" htmlFor="stage-due">
            <Input
              id="stage-due"
              type="date"
              value={stageForm.dueDate}
              onChange={(event) =>
                setStageForm((current) => ({ ...current, dueDate: event.target.value }))
              }
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={punchOpen}
        onClose={() => setPunchOpen(false)}
        title="Add punch item"
        description="Final items to fix before hand-over. Open items block project close-out."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setPunchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-punch-form" disabled={saving}>
              Add item
            </Button>
          </>
        }
      >
        <form id="add-punch-form" className="space-y-3" onSubmit={addPunch}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Field label="Description" htmlFor="punch-desc" requiredMark>
            <Textarea
              id="punch-desc"
              required
              value={punchForm.description}
              onChange={(event) => setPunchForm({ description: event.target.value })}
              placeholder="Touch up paint on north wall"
            />
          </Field>
        </form>
      </Modal>
    </Stack>
  )
}
