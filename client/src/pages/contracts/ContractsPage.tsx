import { useMemo } from 'react'
import { CheckCircle2, FileSignature, FileText, Lock } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Alert,
  Badge,
  DataTable,
  PageHeader,
  PageKpis,
  Stack,
  TableName,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { contractsService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import {
  CONTRACT_STATUS_OPTIONS,
  contractClientName,
  contractQuoteLabel,
  money,
  type ContractRecord,
} from '../../types/contract'

function statusVariant(status: ContractRecord['status']) {
  switch (status) {
    case 'active':
      return 'success' as const
    case 'signed':
      return 'forest' as const
    case 'closed':
      return 'muted' as const
    default:
      return 'warning' as const
  }
}

export function ContractsPage() {
  const navigate = useNavigate()
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canView = hasPermission('contracts.view')
  const contracts = usePagedList<ContractRecord>({
    enabled: canView,
    load: (paging) => contractsService.list(paging),
  })

  const kpis = useMemo(() => {
    const draft = contracts.counts.draft ?? 0
    const live = (contracts.counts.signed ?? 0) + (contracts.counts.active ?? 0)
    const closed = contracts.counts.closed ?? 0
    return [
      {
        id: 'total',
        label: 'Total contracts',
        value: contracts.total,
        icon: <FileSignature className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'draft',
        label: 'Draft',
        value: draft,
        icon: <FileText className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'live',
        label: 'Signed / active',
        value: live,
        icon: <CheckCircle2 className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'closed',
        label: 'Closed',
        value: closed,
        icon: <Lock className="size-5" />,
        tone: 'blue' as const,
      },
    ]
  }, [contracts.counts, contracts.total])

  const columns: Array<DataTableColumn<ContractRecord>> = [
    {
      id: 'number',
      header: 'Contract',
      cell: (contract) => <TableName name={contract.contractNumber} description={contract.title} />,
    },
    {
      id: 'client',
      header: 'Client',
      cell: (contract) => contractClientName(contract),
    },
    {
      id: 'quote',
      header: 'Quote',
      cell: (contract) => contractQuoteLabel(contract),
      className: 'w-28',
    },
    {
      id: 'value',
      header: 'Current value',
      cell: (contract) => money(contract.currentValue),
      className: 'w-32',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (contract) => (
        <Badge variant={statusVariant(contract.status)}>
          {CONTRACT_STATUS_OPTIONS.find((item) => item.value === contract.status)?.label ??
            contract.status}
        </Badge>
      ),
      className: 'w-28',
    },
  ]

  if (!canView) {
    return (
      <PageHeader title="Contracts" description="You do not have permission to view contracts." />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.contracts]}
        icon={<FileSignature className="size-5" />}
        title="Contracts"
        description="Signed agreements and the change orders that adjust them."
        onRefresh={() => contracts.reload()}
        refreshing={contracts.loading}
      />

      <PageKpis loading={contracts.initialLoading} items={kpis} />

      {contracts.error ? <Alert variant="error">{contracts.error}</Alert> : null}

      <DataTable
        columns={columns}
        data={contracts.items}
        getRowId={(contract) => contract._id}
        loading={contracts.loading}
        pagination={contracts.pagination}
        emptyIcon={<FileSignature className="size-5" />}
        emptyMessage="No contracts yet. Convert an approved or sent quote into a contract."
        onRowClick={(contract) => navigate(`/app/contracts/${contract._id}`)}
      />
    </Stack>
  )
}
