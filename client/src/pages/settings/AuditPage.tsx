import { useMemo } from 'react'
import { Activity, Clock, ScrollText, Users } from 'lucide-react'
import {
  Alert,
  Badge,
  DataTable,
  PageHeader,
  PageKpis,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { accessService } from '../../services'
import type { AuditRecord } from '../../types/auth'

export function AuditPage() {
  const entries = usePagedList<AuditRecord>({
    load: (paging) => accessService.listAudit(paging),
  })

  const kpis = useMemo(() => {
    const last24h = entries.counts.last24h ?? 0
    const actors = entries.counts.actors ?? 0
    return [
      {
        id: 'total',
        label: 'Total events',
        value: entries.total,
        icon: <ScrollText className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'recent',
        label: 'Last 24 hours',
        value: last24h,
        icon: <Clock className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'actors',
        label: 'Actors',
        value: actors,
        icon: <Users className="size-5" />,
        tone: 'blue' as const,
      },
      {
        id: 'actions',
        label: 'Action types',
        value: entries.counts.actions ?? 0,
        icon: <Activity className="size-5" />,
        tone: 'gold' as const,
      },
    ]
  }, [entries.counts, entries.total])

  const columns: Array<DataTableColumn<AuditRecord>> = [
    {
      id: 'when',
      header: 'When',
      cell: (entry) => new Date(entry.createdAt).toLocaleString(),
      className: 'w-48',
    },
    {
      id: 'actor',
      header: 'Actor',
      cell: (entry) =>
        entry.actorUserId
          ? `${entry.actorUserId.firstName} ${entry.actorUserId.lastName}`
          : 'System',
    },
    {
      id: 'action',
      header: 'Action',
      cell: (entry) => <Badge>{entry.action}</Badge>,
    },
    {
      id: 'summary',
      header: 'Summary',
      cell: (entry) => entry.summary,
    },
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Audit Log')]}
        icon={<ScrollText className="size-5" />}
        title="Audit Log"
        description="Invites, role changes, and approval decisions."
        onRefresh={() => entries.reload()}
        refreshing={entries.loading}
      />

      <PageKpis loading={entries.initialLoading} items={kpis} />

      {entries.error ? <Alert variant="error">{entries.error}</Alert> : null}

      <DataTable
        columns={columns}
        data={entries.items}
        getRowId={(entry) => entry._id}
        loading={entries.loading}
        pagination={entries.pagination}
        emptyIcon={<ScrollText className="size-5" />}
        emptyMessage="No audit entries yet."
      />
    </Stack>
  )
}
