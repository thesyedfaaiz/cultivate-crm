import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  DataTable,
  PageHeader,
  ProgressBar,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import {
  PROJECT_STATUS_OPTIONS,
  PROJECT_TYPE_OPTIONS,
  money,
  openPunchCount,
  projectClientName,
  stageProgress,
  type ProjectRecord,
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

export function ProjectsPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canView = hasPermission('projects.view')
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ProjectRecord[] }>('/projects')
      setProjects(data.data)
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const columns: Array<DataTableColumn<ProjectRecord>> = [
    {
      id: 'number',
      header: 'Project',
      cell: (project) => (
        <div>
          <strong>{project.projectNumber}</strong>
          <div className="text-sm text-muted">{project.title}</div>
        </div>
      ),
    },
    {
      id: 'client',
      header: 'Client',
      cell: (project) => projectClientName(project),
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-32',
      cell: (project) =>
        PROJECT_TYPE_OPTIONS.find((item) => item.value === project.projectType)?.label ??
        project.projectType,
    },
    {
      id: 'budget',
      header: 'Budget',
      className: 'w-28',
      cell: (project) => money(project.budget),
    },
    {
      id: 'progress',
      header: 'Progress',
      className: 'w-40',
      cell: (project) => (
        <ProgressBar value={stageProgress(project)} empty={project.stages.length === 0} size="sm" />
      ),
    },
    {
      id: 'punch',
      header: 'Punch',
      className: 'w-24',
      cell: (project) => {
        const open = openPunchCount(project)
        return open > 0 ? (
          <Badge variant="warning">{open} open</Badge>
        ) : (
          <Badge variant="muted">Clear</Badge>
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28',
      cell: (project) => (
        <Badge variant={statusVariant(project.status)}>
          {PROJECT_STATUS_OPTIONS.find((item) => item.value === project.status)?.label ??
            project.status}
        </Badge>
      ),
    },
  ]

  if (!canView) {
    return (
      <PageHeader title="Projects" description="You do not have permission to view projects." />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.projects]}
        title="Projects"
        description="Signed contracts become projects. Quote cost becomes the budget; stages and punch list drive close-out."
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={projects}
        getRowId={(project) => project._id}
        loading={loading}
        emptyMessage="No projects yet. Start one from a signed or active contract."
        onRowClick={(project) => navigate(`/app/projects/${project._id}`)}
      />
    </Stack>
  )
}
