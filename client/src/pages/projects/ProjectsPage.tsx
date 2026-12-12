import { useMemo } from 'react'
import { CheckCircle2, CircleCheckBig, FolderKanban, PauseCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  DataTable,
  PageHeader,
  PageKpis,
  ProgressDonut,
  Stack,
  TableName,
  TrimmedDescription,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatWorkLabel } from '../../lib/workCatalog'
import { projectsService } from '../../services'
import { isDesignOnlyProject } from '../../lib/designAccess'
import { useAuthStore } from '../../store/authStore'
import {
  PROJECT_STATUS_OPTIONS,
  money,
  projectClientName,
  projectProgress,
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
  const canViewCosts = hasPermission('costs.view') || hasPermission('costs.manage')
  const designOnly = isDesignOnlyProject(hasPermission)
  const projects = usePagedList<ProjectRecord>({
    enabled: canView,
    load: (paging) => projectsService.list(paging),
  })

  const kpis = useMemo(() => {
    const active = projects.counts.active ?? 0
    const onHold = projects.counts.on_hold ?? 0
    const done = projects.counts.done ?? 0
    return [
      {
        id: 'total',
        label: 'Total projects',
        value: projects.total,
        icon: <FolderKanban className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'active',
        label: 'Active',
        value: active,
        icon: <CheckCircle2 className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'hold',
        label: 'On hold',
        value: onHold,
        icon: <PauseCircle className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'done',
        label: 'Done',
        value: done,
        icon: <CircleCheckBig className="size-5" />,
        tone: 'blue' as const,
      },
    ]
  }, [projects.counts, projects.total])

  const columns: Array<DataTableColumn<ProjectRecord>> = [
    {
      id: 'number',
      header: 'Project',
      className: 'w-[28%]',
      cell: (project) => <TableName name={project.projectNumber} description={project.title} />,
    },
    {
      id: 'client',
      header: 'Client',
      className: 'w-[20%]',
      cell: (project) => (
        <TrimmedDescription className="mt-0 text-ink" text={projectClientName(project)} />
      ),
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-[16%]',
      cell: (project) => (
        <TrimmedDescription
          className="mt-0"
          text={formatWorkLabel(project.workType, project.projectTypes)}
        />
      ),
    },
    {
      id: 'budget',
      header: 'Expected cost',
      className: 'w-24 whitespace-nowrap',
      cell: (project) => money(project.budget),
    },
    {
      id: 'progress',
      header: 'Progress',
      className: 'w-16',
      cell: (project) => (
        <ProgressDonut
          value={projectProgress(project)}
          empty={project.services.length === 0}
        />
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-24',
      cell: (project) => (
        <Badge variant={statusVariant(project.status)}>
          {PROJECT_STATUS_OPTIONS.find((item) => item.value === project.status)?.label ??
            project.status}
        </Badge>
      ),
    },
    {
      ...createdAtColumn<ProjectRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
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
        icon={<FolderKanban className="size-5" />}
        title="Projects"
        description="Delivery of signed contracts, from kickoff to close-out."
        onRefresh={() => projects.reload()}
        refreshing={projects.loading}
      />

      <PageKpis loading={projects.initialLoading} items={kpis} />

      {projects.error ? <Alert variant="error">{projects.error}</Alert> : null}

      <DataTable
        columns={columns.filter((column) => {
          if (column.id === 'budget' && !canViewCosts) return false
          if (designOnly && (column.id === 'budget' || column.id === 'progress')) return false
          return true
        })}
        data={projects.items}
        getRowId={(project) => project._id}
        loading={projects.loading}
        pagination={projects.pagination}
        emptyIcon={<FolderKanban className="size-5" />}
        emptyMessage="No projects yet. Start one from a signed or active contract."
        onRowClick={(project) => navigate(`/app/projects/${project._id}`)}
      />
    </Stack>
  )
}
