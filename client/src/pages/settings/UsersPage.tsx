import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import {
  Alert,
  Button,
  Checkbox,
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
import type { LocationRecord, MemberRecord, RoleRecord } from '../../types/auth'

interface InviteRecord {
  _id: string
  email: string
  status: string
  expiresAt: string
  inviteUrl?: string
  roleIds: Array<{ _id: string; name: string }>
  locationIds: Array<{ _id: string; name: string }>
}

export function UsersPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canInvite = hasPermission('users.invite')
  const [members, setMembers] = useState<MemberRecord[]>([])
  const [invites, setInvites] = useState<InviteRecord[]>([])
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [locations, setLocations] = useState<LocationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    roleId: '',
    locationIds: [] as string[],
  })

  async function load() {
    setLoading(true)
    try {
      const [membersRes, invitesRes, rolesRes, locationsRes] = await Promise.all([
        api.get<{ success: boolean; data: MemberRecord[] }>('/access/members'),
        api.get<{ success: boolean; data: InviteRecord[] }>('/access/invites'),
        api.get<{ success: boolean; data: RoleRecord[] }>('/access/roles'),
        api.get<{ success: boolean; data: LocationRecord[] }>('/organization/locations'),
      ])
      setMembers(membersRes.data.data)
      setInvites(invitesRes.data.data)
      setRoles(rolesRes.data.data)
      setLocations(locationsRes.data.data)
      setForm((current) => ({
        ...current,
        roleId: current.roleId || rolesRes.data.data[0]?._id || '',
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

  function openInviteModal() {
    setForm((current) => ({
      email: '',
      firstName: '',
      lastName: '',
      roleId: current.roleId || roles[0]?._id || '',
      locationIds: [],
    }))
    setModalError('')
    setInviteUrl('')
    setModalOpen(true)
  }

  async function onInvite(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    setInviteUrl('')
    try {
      const { data } = await api.post<{ success: boolean; data: InviteRecord }>('/access/invites', {
        email: form.email,
        firstName: form.firstName || undefined,
        lastName: form.lastName || undefined,
        roleIds: [form.roleId],
        locationIds: form.locationIds,
      })
      if (data.data.inviteUrl) {
        setInviteUrl(data.data.inviteUrl)
      }
      await load()
      if (!data.data.inviteUrl) {
        setModalOpen(false)
      }
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function toggleLocation(id: string) {
    setForm((current) => ({
      ...current,
      locationIds: current.locationIds.includes(id)
        ? current.locationIds.filter((item) => item !== id)
        : [...current.locationIds, id],
    }))
  }

  const memberColumns: Array<DataTableColumn<MemberRecord>> = [
    {
      id: 'person',
      header: 'Person',
      cell: (member) => (
        <div>
          <strong>
            {member.userId.firstName} {member.userId.lastName}
          </strong>
          <div className="text-sm text-muted">{member.userId.email}</div>
        </div>
      ),
    },
    {
      id: 'roles',
      header: 'Roles',
      cell: (member) => member.roleIds.map((role) => role.name).join(', '),
    },
    {
      id: 'locations',
      header: 'Locations',
      cell: (member) =>
        member.locationIds.length
          ? member.locationIds.map((location) => location.name).join(', ')
          : 'All (via role scope)',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (member) => `${member.status}${member.isOwner ? ' · Owner' : ''}`,
      className: 'w-36',
    },
  ]

  const inviteColumns: Array<DataTableColumn<InviteRecord>> = [
    {
      id: 'email',
      header: 'Email',
      cell: (invite) => invite.email,
    },
    {
      id: 'roles',
      header: 'Roles',
      cell: (invite) => invite.roleIds.map((role) => role.name).join(', '),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (invite) => invite.status,
      className: 'w-28',
    },
    {
      id: 'expires',
      header: 'Expires',
      cell: (invite) => new Date(invite.expiresAt).toLocaleString(),
      className: 'w-48',
    },
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Users')]}
        title="Users & Invites"
        description="Invite-only staff membership. Each person joins this tenant with roles and locations."
        actions={
          canInvite ? (
            <Button type="button" onClick={openInviteModal}>
              <Plus className="size-4" />
              Invite teammate
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={memberColumns}
        data={members}
        getRowId={(member) => member._id}
        loading={loading}
        emptyMessage="No members yet."
        toolbar={<strong className="text-sm">Members</strong>}
      />

      <DataTable
        columns={inviteColumns}
        data={invites}
        getRowId={(invite) => invite._id}
        loading={loading}
        emptyMessage="No invites yet."
        toolbar={<strong className="text-sm">Invites</strong>}
      />

      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Invite teammate"
        description="Send an invite with a role and optional location assignment."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              {inviteUrl ? 'Done' : 'Cancel'}
            </Button>
            {!inviteUrl ? (
              <Button type="submit" form="invite-form" disabled={saving}>
                {saving ? 'Sending…' : 'Send invite'}
              </Button>
            ) : null}
          </>
        }
      >
        <form id="invite-form" className="space-y-4" onSubmit={onInvite}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          {inviteUrl ? (
            <Alert variant="success">
              Invite created. Dev link:{' '}
              <a className="underline" href={inviteUrl}>
                {inviteUrl}
              </a>
            </Alert>
          ) : null}
          <Row>
            <Field label="Email" htmlFor="email">
              <Input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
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
          </Row>
          <Row>
            <Field label="First name" htmlFor="firstName">
              <Input
                id="firstName"
                value={form.firstName}
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
              />
            </Field>
            <Field label="Last name" htmlFor="lastName">
              <Input
                id="lastName"
                value={form.lastName}
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
              />
            </Field>
          </Row>
          <Stack>
            <span className="text-sm text-muted">Assign locations</span>
            <Row>
              {locations.map((location) => (
                <Checkbox
                  key={location._id}
                  id={`loc-${location._id}`}
                  label={location.name}
                  checked={form.locationIds.includes(location._id)}
                  onChange={() => toggleLocation(location._id)}
                />
              ))}
            </Row>
          </Stack>
        </form>
      </Modal>
    </Stack>
  )
}
