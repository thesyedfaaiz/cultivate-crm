import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeftRight, Check, CheckCircle2, DollarSign, Percent, Plus, Scale, Shield } from 'lucide-react'
import {
  Alert,
  Button,
  DataTable,
  Field,
  Input,
  Drawer,
  PageHeader,
  PageKpis,
  Row,
  Select,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { accessService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { ApprovalLimitRecord, RoleRecord } from '../../types/auth'

export function ApprovalLimitsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('approval_limits.manage')
  const [limits, setLimits] = useState<ApprovalLimitRecord[]>([])
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [loading, setLoading] = useState(canManage)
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
    if (!canManage) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [limitList, roleList] = await Promise.all([
        accessService.listApprovalLimits(),
        accessService.listRoles(),
      ])
      const editableRoles = roleList.filter((role) => !role.isLocked)
      setLimits(limitList)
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

  const kpis = useMemo(() => {
    const active = limits.filter((item) => item.isActive).length
    const discount = limits.filter((item) => item.limitType === 'quote.discount').length
    const changeOrder = limits.filter((item) => item.limitType === 'change_order').length
    return [
      {
        id: 'total',
        label: 'Total limits',
        value: limits.length,
        icon: <Scale className="size-5" />,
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
        id: 'discount',
        label: 'Quote discount',
        value: discount,
        icon: <Percent className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'change-order',
        label: 'Change order',
        value: changeOrder,
        icon: <ArrowLeftRight className="size-5" />,
        tone: 'blue' as const,
      },
    ]
  }, [limits])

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
      await accessService.upsertApprovalLimit({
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
      cell: (limit) => (limit.limitType === 'quote.discount' ? 'Quote discount' : 'Change order'),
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
    createdAtColumn<ApprovalLimitRecord>(),
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Approval limits')]}
        icon={<Scale className="size-5" />}
        title="Approval limits"
        description="How far each role can go before a quote discount or change order needs approval."
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canManage ? (
            <Button type="button" onClick={openModal} icon={<Plus className="size-4" />}>
              Add limit
            </Button>
          ) : null
        }
      />

      {canManage ? <PageKpis loading={loading && limits.length === 0} items={kpis} /> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

      {canManage ? (
        <DataTable
          columns={columns}
          data={limits}
          getRowId={(limit) => limit._id}
          loading={loading}
          emptyIcon={<Scale className="size-5" />}
          emptyMessage="No approval limits configured."
        />
      ) : (
        <Alert variant="info" persistent>
          Approval limits are available to roles that can configure them.
        </Alert>
      )}

      <Drawer
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        icon={<Scale className="size-5" />}
        title="Approval limit"
        description="Set dollar and percent caps for a role."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="limit-form" disabled={saving} icon={<Check className="size-4" />}>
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
                leadingIcon={<Shield className="size-4" />}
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
                leadingIcon={<Scale className="size-4" />}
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
                leadingIcon={<DollarSign className="size-4" />}
                id="maxAmountCents"
                type="number"
                min={0}
                value={form.maxAmountCents}
                onChange={(event) => setForm({ ...form, maxAmountCents: event.target.value })}
              />
            </Field>
            <Field label="Max percent" htmlFor="maxPercent">
              <Input
                leadingIcon={<Percent className="size-4" />}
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
      </Drawer>
    </Stack>
  )
}
