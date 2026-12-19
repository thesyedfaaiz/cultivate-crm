import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Mail,
  Pencil,
  Phone,
  Plus,
  Send,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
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

function memberStatusLabel(status: string) {
  if (status === 'disabled') return 'Inactive'
  if (status === 'active') return 'Active'
  return status
}

export function UsersPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const isOwner = useAuthStore((state) => state.membership?.isOwner)
  const currentMembershipId = useAuthStore((state) => state.membership?.id)
  const canInvite = hasPermission('users.invite')
  const canManage = hasPermission('users.manage')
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
  const [editOpen, setEditOpen] = useState(false)
  const [editMember, setEditMember] = useState<MemberRecord | null>(null)
  const [editError, setEditError] = useState('')
  const [editForm, setEditForm] = useState({
    roleId: '',
    locationIds: [] as string[],
    active: true,
  })
  const [deactivateTarget, setDeactivateTarget] = useState<MemberRecord | null>(null)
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

  const assignableRoles = useMemo(
    () => roles.filter((role) => isOwner || role.systemKey !== 'owner'),
    [roles, isOwner],
  )
  const assignableLocations = useMemo(
    () => locations.filter((location) => location.isActive !== false),
    [locations],
  )
  const allLocationIds = useMemo(
    () => assignableLocations.map((location) => location._id),
    [assignableLocations],
  )
  const allLocationsSelected =
    allLocationIds.length > 0 && allLocationIds.every((id) => form.locationIds.includes(id))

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

  function setAllLocations(selected: boolean) {
    setForm((current) => ({
      ...current,
      locationIds: selected ? [...allLocationIds] : [],
    }))
  }

  const editAllLocationsSelected =
    allLocationIds.length > 0 && allLocationIds.every((id) => editForm.locationIds.includes(id))

  function toggleEditLocation(id: string) {
    setEditForm((current) => ({
      ...current,
      locationIds: current.locationIds.includes(id)
        ? current.locationIds.filter((item) => item !== id)
        : [...current.locationIds, id],
    }))
  }

  function setEditAllLocations(selected: boolean) {
    setEditForm((current) => ({
      ...current,
      locationIds: selected ? [...allLocationIds] : [],
    }))
  }

  function openEditMember(member: MemberRecord) {
    setEditMember(member)
    setEditForm({
      roleId: member.roleIds[0]?._id || roles[0]?._id || '',
      locationIds: member.locationIds.map((location) => location._id),
      active: member.status !== 'disabled',
    })
    setEditError('')
    setEditOpen(true)
  }

  async function saveMemberEdit(event: FormEvent) {
    event.preventDefault()
    if (!editMember) return
    setSaving(true)
    setEditError('')
    try {
      await accessService.updateMembership(editMember._id, {
        roleIds: [editForm.roleId],
        locationIds: editForm.locationIds,
        status: editForm.active ? 'active' : 'disabled',
      })
      setEditOpen(false)
      setEditMember(null)
      members.reload()
    } catch (err) {
      setEditError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function setMemberActive(member: MemberRecord, active: boolean) {
    setSaving(true)
    setError('')
    try {
      await accessService.updateMembership(member._id, {
        status: active ? 'active' : 'disabled',
      })
      setDeactivateTarget(null)
      members.reload()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function canDeactivate(member: MemberRecord) {
    return member._id !== currentMembershipId && member.status !== 'disabled'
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
      cell: (member) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge variant={member.status === 'disabled' ? 'muted' : 'success'}>
            {memberStatusLabel(member.status)}
          </Badge>
          {member.isOwner ? <Badge variant="gold">Owner</Badge> : null}
        </span>
      ),
      className: 'w-36 whitespace-nowrap',
    },
    {
      ...createdAtColumn<MemberRecord>(),
      className: 'w-[7.5rem] whitespace-nowrap',
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: '',
            className: 'w-44 text-right whitespace-nowrap',
            cell: (member: MemberRecord) => (
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openEditMember(member)}
                >
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
                {member.status === 'disabled' ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => void setMemberActive(member, true)}
                  >
                    <UserCheck className="size-3.5" />
                    Activate
                  </Button>
                ) : canDeactivate(member) ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => setDeactivateTarget(member)}
                  >
                    <UserX className="size-3.5" />
                    Inactive
                  </Button>
                ) : null}
              </div>
            ),
          } satisfies DataTableColumn<MemberRecord>,
        ]
      : []),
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
                {assignableRoles.map((role) => (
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted">Assign locations</span>
              {assignableLocations.length > 0 ? (
                <Toggle
                  label="All locations"
                  checked={allLocationsSelected}
                  onChange={setAllLocations}
                />
              ) : null}
            </div>
            <Row>
              {assignableLocations.map((location) => (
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

      <Drawer
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        icon={<User className="size-5" />}
        title="Edit member"
        description={
          editMember
            ? `${editMember.userId.firstName} ${editMember.userId.lastName} · ${editMember.userId.email}`
            : undefined
        }
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="edit-member-form" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        }
      >
        <form id="edit-member-form" className="space-y-4" onSubmit={saveMemberEdit}>
          {editError ? <Alert variant="error">{editError}</Alert> : null}
          <Field label="Role" htmlFor="edit-roleId">
            <Select
              leadingIcon={<Shield className="size-4" />}
              id="edit-roleId"
              value={editForm.roleId}
              onChange={(event) => setEditForm({ ...editForm, roleId: event.target.value })}
            >
              {assignableRoles.map((role) => (
                <option key={role._id} value={role._id}>
                  {role.name}
                </option>
              ))}
            </Select>
          </Field>
          <Stack>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted">Assign locations</span>
              {assignableLocations.length > 0 ? (
                <Toggle
                  label="All locations"
                  checked={editAllLocationsSelected}
                  onChange={setEditAllLocations}
                />
              ) : null}
            </div>
            <Row>
              {assignableLocations.map((location) => (
                <Toggle
                  key={location._id}
                  label={location.name}
                  checked={editForm.locationIds.includes(location._id)}
                  onChange={() => toggleEditLocation(location._id)}
                />
              ))}
            </Row>
          </Stack>
          {editMember && editMember._id === currentMembershipId ? (
            <Alert persistent>You cannot deactivate your own account here.</Alert>
          ) : (
            <Toggle
              label="Active member"
              checked={editForm.active}
              onChange={(checked) => setEditForm({ ...editForm, active: checked })}
            />
          )}
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => !saving && setDeactivateTarget(null)}
        onConfirm={() => deactivateTarget && void setMemberActive(deactivateTarget, false)}
        icon={<UserX className="size-5" />}
        title="Mark member inactive?"
        description={
          deactivateTarget
            ? `${deactivateTarget.userId.firstName} ${deactivateTarget.userId.lastName} will lose access to this company. You can activate them again later.`
            : undefined
        }
        confirmLabel="Mark inactive"
        busyLabel="Updating…"
        busy={saving}
      />
    </Stack>
  )
}
