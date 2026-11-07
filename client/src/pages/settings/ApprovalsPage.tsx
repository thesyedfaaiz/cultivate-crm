import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import {
  Alert,
  Button,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  Row,
  Select,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'
import type { ApprovalLimitRecord, RoleRecord } from '../../types/auth'

export function ApprovalsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('approval_limits.manage')
  const [limits, setLimits] = useState<ApprovalLimitRecord[]>([])
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    roleId: '',
    limitType: 'quote.discount' as 'quote.discount' | 'change_order',
    maxAmountCents: '50000',
    maxPercent: '10',
  })

  async function load() {
    setLoading(true)
    try {
      const [limitsRes, rolesRes] = await Promise.all([
        api.get<{ success: boolean; data: ApprovalLimitRecord[] }>('/access/approval-limits'),
        api.get<{ success: boolean; data: RoleRecord[] }>('/access/roles'),
      ])
      const editableRoles = rolesRes.data.data.filter((role) => !role.isLocked)
      setLimits(limitsRes.data.data)
      setRoles(editableRoles)
      setForm((current) => ({
        ...current,
        roleId: current.roleId || editableRoles[0]?._id || '',
      }))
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

  function openModal() {
    setForm((current) => ({
      roleId: current.roleId || roles[0]?._id || '',
      limitType: 'quote.discount',
      maxAmountCents: '50000',
      maxPercent: '10',
    }))
    setModalError('')
    setModalOpen(true)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    try {
      await api.put('/access/approval-limits', {
        roleId: form.roleId,
        limitType: form.limitType,
        maxAmountCents: form.maxAmountCents ? Number(form.maxAmountCents) : null,
        maxPercent: form.maxPercent ? Number(form.maxPercent) : null,
        isActive: true,
      })
      setModalOpen(false)
      await load()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<ApprovalLimitRecord>> = [
    {
      id: 'role',
      header: 'Role',
      cell: (limit) => limit.roleId?.name,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (limit) => limit.limitType,
    },
    {
      id: 'amount',
      header: 'Max amount',
      cell: (limit) =>
        limit.maxAmountCents == null ? '—' : `$${(limit.maxAmountCents / 100).toFixed(2)}`,
    },
    {
      id: 'percent',
      header: 'Max %',
      cell: (limit) => (limit.maxPercent == null ? '—' : `${limit.maxPercent}%`),
      className: 'w-24',
    },
    {
      id: 'active',
      header: 'Active',
      cell: (limit) => (limit.isActive ? 'Yes' : 'No'),
      className: 'w-24',
    },
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Approvals')]}
        title="Approval Limits"
        description="Permissions decide whether someone may discount. Limits decide how far before an approval request is required."
        actions={
          canManage ? (
            <Button type="button" onClick={openModal}>
              <Plus className="size-4" />
              Upsert limit
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={limits}
        getRowId={(limit) => limit._id}
        loading={loading}
        emptyMessage="No approval limits configured."
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Upsert approval limit"
        description="Set dollar and percent caps for a role."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="limit-form" disabled={saving}>
              {saving ? 'Saving…' : 'Save limit'}
            </Button>
          </>
        }
      >
        <form id="limit-form" className="space-y-4" onSubmit={onSubmit}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          <Row>
            <Field label="Role" htmlFor="roleId">
              <Select
                id="roleId"
                value={form.roleId}
                onChange={(event) => setForm({ ...form, roleId: event.target.value })}
              >
                {roles.map((role) => (
                  <option key={role._id} value={role._id}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Limit type" htmlFor="limitType">
              <Select
                id="limitType"
                value={form.limitType}
                onChange={(event) =>
                  setForm({
                    ...form,
                    limitType: event.target.value as 'quote.discount' | 'change_order',
                  })
                }
              >
                <option value="quote.discount">Quote discount</option>
                <option value="change_order">Change order</option>
              </Select>
            </Field>
          </Row>
          <Row>
            <Field label="Max amount (cents)" htmlFor="maxAmountCents">
              <Input
                id="maxAmountCents"
                type="number"
                min={0}
                value={form.maxAmountCents}
                onChange={(event) => setForm({ ...form, maxAmountCents: event.target.value })}
              />
            </Field>
            <Field label="Max percent" htmlFor="maxPercent">
              <Input
                id="maxPercent"
                type="number"
                min={0}
                max={100}
                value={form.maxPercent}
                onChange={(event) => setForm({ ...form, maxPercent: event.target.value })}
              />
            </Field>
          </Row>
        </form>
      </Modal>
    </Stack>
  )
}
