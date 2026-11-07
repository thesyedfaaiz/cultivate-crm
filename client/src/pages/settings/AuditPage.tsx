import { useEffect, useState } from 'react'
import {
  Alert,
  Badge,
  DataTable,
  PageHeader,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import type { AuditRecord } from '../../types/auth'

export function AuditPage() {
  const [entries, setEntries] = useState<AuditRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    void api
      .get<{ success: boolean; data: AuditRecord[] }>('/access/audit')
      .then((response) => {
        setEntries(response.data.data)
        setError('')
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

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
        title="Audit Log"
        description="Signup, invites, role changes, and approval decisions are recorded here."
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={entries}
        getRowId={(entry) => entry._id}
        loading={loading}
        emptyMessage="No audit entries yet."
      />
    </Stack>
  )
}
