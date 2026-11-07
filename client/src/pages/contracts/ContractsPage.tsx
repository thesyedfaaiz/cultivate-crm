import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  const [contracts, setContracts] = useState<ContractRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    if (!canView) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data } = await api.get<{ success: boolean; data: ContractRecord[] }>('/contracts')
      setContracts(data.data)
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

  const columns: Array<DataTableColumn<ContractRecord>> = [
    {
      id: 'number',
      header: 'Contract',
      cell: (contract) => (
        <div>
          <strong>{contract.contractNumber}</strong>
          <div className="text-sm text-muted">{contract.title}</div>
        </div>
      ),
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
        title="Contracts"
        description="Approved quotes become contracts here. Change orders keep the contract value current."
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={contracts}
        getRowId={(contract) => contract._id}
        loading={loading}
        emptyMessage="No contracts yet. Convert an approved or sent quote into a contract."
        onRowClick={(contract) => navigate(`/app/contracts/${contract._id}`)}
      />
    </Stack>
  )
}
