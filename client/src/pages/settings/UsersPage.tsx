import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Mail, Phone, Plus, Send, Shield, ShieldCheck, User, UserCheck, Users } from 'lucide-react'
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
  TableName,
  TrimmedDescription,
  Toggle,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { usePagedList } from '../../hooks/usePagedList'
import { getErrorMessage } from '../../lib/api'
import { formatPhone, storedPhone } from '../../lib/phone'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatDateTime } from '../../lib/formatDate'
import { accessService, organizationService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type {
  InviteRecord,
  LocationRecord,
  MemberRecord,
  RoleRecord,
} from '../../types/auth'

export function UsersPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canInvite = hasPermission('users.invite')
  const members = usePagedList<MemberRecord>({
    load: (paging) => accessService.listMembers(paging),
  })
  const invites = usePagedList<InviteRecord>({
    load: (paging) => accessService.listInvites(paging),
  })
  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [locations, setLocations] = useState<LocationRecord[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [inviteDismissed, setInviteDismissed] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    roleId: '',
    locationIds: [] as string[],
  })

  async function load() {
    try {
      const [roleList, locationList] = await Promise.all([
        accessService.listRoles(),
        organizationService.listLocations(),
      ])
      setRoles(roleList)
      setLocations(locationList)
      setForm((current) => ({
        ...current,
        roleId: current.roleId || roleList[0]?._id || '',
      }))
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const kpis = useMemo(() => {
    const owners = members.counts.owners ?? 0
    const pendingInvites = invites.counts.pending ?? 0
    return [
      {
        id: 'members',
        label: 'Members',
        value: members.total,
        icon: <Users className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'owners',
        label: 'Owners',
        value: owners,
        icon: <ShieldCheck className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'invites',
        label: 'Pending invites',
        value: pendingInvites,
        icon: <Mail className="size-5" />,
        tone: 'orange' as const,
      },
      {
        id: 'active',
        label: 'Active users',
        value: members.counts.active ?? 0,
        icon: <UserCheck className="size-5" />,
        tone: 'blue' as const,
      },
    ]
  }, [members.counts, members.total, invites.counts])

  function openInviteModal() {
    setForm((current) => ({
      email: '',
      firstName: '',
      lastName: '',
      phone: '',
      roleId: current.roleId || roles[0]?._id || '',
      locationIds: [],
    }))
    setModalError('')
    setInviteUrl('')
    setInviteDismissed(false)
    setModalOpen(true)
  }

  async function onInvite(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setModalError('')
    setInviteUrl('')
    setInviteDismissed(false)
    try {
      const invite = await accessService.createInvite({
        email: form.email,
        firstName: form.firstName || undefined,
        lastName: form.lastName || undefined,
        phone: storedPhone(form.phone),
        roleIds: [form.roleId],
        locationIds: form.locationIds,
      })
      if (invite.inviteUrl) {
        setInviteUrl(invite.inviteUrl)
      }
      invites.reset()
      await load()
      if (!invite.inviteUrl) {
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
      className: 'w-[28%]',
      cell: (member) => (
        <TableName
          name={`${member.userId.firstName} ${member.userId.lastName}`}
          description={member.userId.email}
        />
      ),
    },
    {
      id: 'roles',
      header: 'Roles',
      className: 'w-[22%]',
      cell: (member) => (
        <TrimmedDescription
          className="mt-0"
          text={member.roleIds.map((role) => role.name).join(', ')}
        />
      ),
    },
    {
      id: 'locations',
      header: 'Locations',
      className: 'w-[22%]',
      cell: (member) => (
        <TrimmedDescription
          className="mt-0"
          text={
            member.locationIds.length
              ? member.locationIds.map((location) => location.name).join(', ')
              : 'All (via role scope)'
          }
        />
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (member) => `${member.status}${member.isOwner ? ' · Owner' : ''}`,
      className: 'w-32 whitespace-nowrap',
    },
    {
      ...createdAtColumn<MemberRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  const inviteColumns: Array<DataTableColumn<InviteRecord>> = [
    {
      id: 'email',
      header: 'Email',
      className: 'w-[28%]',
      cell: (invite) => <TrimmedDescription className="mt-0 text-ink" text={invite.email} />,
    },
    {
      id: 'roles',
      header: 'Roles',
      className: 'w-[18%]',
      cell: (invite) => (
        <TrimmedDescription
          className="mt-0"
          text={invite.roleIds.map((role) => role.name).join(', ') || '—'}
        />
      ),
    },
    {
      id: 'status',
      header: 'Status',
      className: 'w-28 whitespace-nowrap',
      cell: (invite) => (invite.status === 'pending' ? 'Invite sent' : invite.status),
    },
    {
      id: 'expires',
      header: 'Expires',
      className: 'w-44 whitespace-nowrap',
      cell: (invite) => (
        <span className="text-sm text-muted">{formatDateTime(invite.expiresAt)}</span>
      ),
    },
    {
      ...createdAtColumn<InviteRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
  ]

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Users')]}
        icon={<Users className="size-5" />}
        title="Users & Invites"
        description="Invite staff and assign their roles and locations."
        onRefresh={() => {
          members.reload()
          invites.reload()
        }}
        refreshing={members.loading || invites.loading}
        actions={
          canInvite ? (
            <Button type="button" onClick={openInviteModal}>
              <Plus className="size-4" />
              Invite teammate
            </Button>
          ) : null
        }
      />

      <PageKpis loading={members.initialLoading || invites.initialLoading} items={kpis} />

      {error || members.error || invites.error ? (
        <Alert variant="error">{error || members.error || invites.error}</Alert>
      ) : null}

      <DataTable
        columns={memberColumns}
        data={members.items}
        getRowId={(member) => member._id}
        loading={members.loading}
        pagination={members.pagination}
        emptyIcon={<Users className="size-5" />}
        emptyMessage="No members yet."
        toolbar={<strong className="text-sm">Members</strong>}
      />

      <DataTable
        columns={inviteColumns}
        data={invites.items}
        getRowId={(invite) => invite._id}
        loading={invites.loading}
        pagination={invites.pagination}
        emptyIcon={<Mail className="size-5" />}
        emptyMessage="No invites yet."
        toolbar={<strong className="text-sm">Invites</strong>}
      />

      <Drawer
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        icon={<Mail className="size-5" />}
        title="Invite teammate"
        description="Create an invite with a role and optional location assignment."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setModalOpen(false)}>
              {inviteUrl ? 'Done' : 'Cancel'}
            </Button>
            {!inviteUrl ? (
              <Button type="submit" form="invite-form" disabled={saving} icon={<Send className="size-4" />}>
                {saving ? 'Creating…' : 'Create invite'}
              </Button>
            ) : null}
          </>
        }
      >
        <form id="invite-form" className="space-y-4" onSubmit={onInvite}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}
          {inviteUrl && !inviteDismissed ? (
            <Alert variant="success" onClose={() => setInviteDismissed(true)}>
              Invite created. Email is not sending yet — share this link:{' '}
              <a className="underline break-all" href={inviteUrl}>
                {inviteUrl}
              </a>
            </Alert>
          ) : null}
          <Row>
            <Field label="Email" htmlFor="email">
              <Input
                leadingIcon={<Mail className="size-4" />}
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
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
          </Row>
          <Row className="sm:grid-cols-3">
            <Field label="First name" htmlFor="firstName">
              <Input
                leadingIcon={<User className="size-4" />}
                id="firstName"
                value={form.firstName}
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
              />
            </Field>
            <Field label="Last name" htmlFor="lastName">
              <Input
                leadingIcon={<User className="size-4" />}
                id="lastName"
                value={form.lastName}
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
              />
            </Field>
            <Field label="Phone number" htmlFor="phone">
              <Input
                leadingIcon={<Phone className="size-4" />}
                id="phone"
                type="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                onBlur={() => setForm((current) => ({ ...current, phone: formatPhone(current.phone) }))}
              />
            </Field>
          </Row>
          <Stack>
            <span className="text-sm text-muted">Assign locations</span>
            <Row>
              {locations.map((location) => (
                <Toggle
                  key={location._id}
                  label={location.name}
                  checked={form.locationIds.includes(location._id)}
                  onChange={() => toggleLocation(location._id)}
                />
              ))}
            </Row>
          </Stack>
        </form>
      </Drawer>
    </Stack>
  )
}
