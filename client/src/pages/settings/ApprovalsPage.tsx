import { useState } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Alert, PageHeader, Stack, crumb } from '../../components/ui'
import { useAuthStore } from '../../store/authStore'
import { ApprovalQueue } from './ApprovalQueue'

export function ApprovalsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canView = hasPermission('approvals.view')
  const canDecide = hasPermission('approvals.decide')
  const [refreshToken, setRefreshToken] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Approvals')]}
        icon={<ClipboardCheck className="size-5" />}
        title="Approvals"
        description="Quotes and change orders waiting for a decision."
        onRefresh={() => setRefreshToken((value) => value + 1)}
        refreshing={refreshing}
      />

      {canView ? (
        <ApprovalQueue
          canDecide={canDecide}
          refreshToken={refreshToken}
          onLoading={setRefreshing}
        />
      ) : (
        <Alert variant="info" persistent>
          The approval queue is available to roles that can view approvals.
        </Alert>
      )}
    </Stack>
  )
}
