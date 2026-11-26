import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, FileText, KeyRound, Lock, Pencil, Plus, Shield, Trash2 } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Field,
  Input,
  Drawer,
  Toggle,
  PageHeader,
  PageKpis,
  Stack,
  TableName,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { accessService } from '../../services'
import { useAuthStore } from '../../store/authStore'
import type { PermissionDefinition, PermissionScope, RoleRecord } from '../../types/auth'

type RoleModalMode = 'create' | 'edit'

function PermissionPicker({
  permissions,
  selectedKeys,
  disabled,
  onToggle,
}: {
  permissions: PermissionDefinition[]
  selectedKeys: string[]
  disabled?: boolean
  onToggle: (key: string) => void
}) {
  const grouped = useMemo(
    () =>
      permissions.reduce<Record<string, PermissionDefinition[]>>((acc, item) => {
        acc[item.module] = acc[item.module] ?? []
        acc[item.module]!.push(item)
        return acc
      }, {}),
    [permissions],
  )

  return (
    <Stack className="gap-4">
      {Object.entries(grouped).map(([moduleName, items]) => (
        <Stack key={moduleName} className="gap-2">
          <strong className="capitalize text-ink">{moduleName}</strong>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {items.map((permission) => (
              <Toggle
                key={permission.key}
                size="sm"
                disabled={disabled}
                checked={selectedKeys.includes(permission.key)}
                onChange={() => onToggle(permission.key)}
                className="cultivate-glass-soft w-full items-start gap-3 rounded-xl px-3 py-2.5"
                label={
                  <span>
                    <strong className="block text-sm">{permission.key}</strong>
                    <span className="block text-sm font-normal text-muted">{permission.description}</span>
                  </span>
                }
              />
            ))}
          </div>
        </Stack>
      ))}
    </Stack>
  )
}

export function RolesPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canManage = hasPermission('roles.manage')

  const [roles, setRoles] = useState<RoleRecord[]>([])
  const [permissions, setPermissions] = useState<PermissionDefinition[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<RoleRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<RoleModalMode>('create')
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  async function load() {
    setLoading(true)
    try {
      const [roleList, permissionList] = await Promise.all([
        accessService.listRoles(),
        accessService.listPermissions(),
      ])
      setRoles(roleList)
      setPermissions(permissionList)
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
    const system = roles.filter((item) => item.isSystem).length
    const custom = roles.filter((item) => !item.isSystem).length
    const locked = roles.filter((item) => item.isLocked).length
    return [
      {
        id: 'total',
        label: 'Total roles',
        value: roles.length,
        icon: <Shield className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'system',
        label: 'System',
        value: system,
        icon: <KeyRound className="size-5" />,
        tone: 'blue' as const,
      },
      {
        id: 'custom',
        label: 'Custom',
        value: custom,
        icon: <Plus className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'locked',
        label: 'Locked',
        value: locked,
        icon: <Lock className="size-5" />,
        tone: 'orange' as const,
      },
    ]
  }, [roles])

  function openCreateModal() {
    setModalMode('create')
    setEditingRole(null)
    setName('')
    setDescription('')
    setSelectedKeys([])
    setModalError('')
    setModalOpen(true)
  }

  function openEditModal(role: RoleRecord) {
    setModalMode('edit')
    setEditingRole(role)
    setName(role.name)
    setDescription(role.description ?? '')
    setSelectedKeys(role.permissions.map((item) => item.permissionKey))
    setModalError('')
    setModalOpen(true)
  }

  function closeModal() {
    if (saving) return
    setModalOpen(false)
    setEditingRole(null)
    setModalError('')
  }

  function toggleKey(key: string) {
    setSelectedKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!canManage) return

    if (!selectedKeys.length) {
      setModalError('Select at least one permission.')
      return
    }

    setSaving(true)
    setModalError('')

    const permissionPayload = selectedKeys.map((permissionKey) => ({
      permissionKey,
      scope:
        editingRole?.permissions.find((item) => item.permissionKey === permissionKey)?.scope ??
        ('organization' as PermissionScope),
    }))

    try {
      if (modalMode === 'create') {
        await accessService.createRole({
          name,
          description: description || undefined,
          permissions: permissionPayload,
        })
      } else if (editingRole) {
        await accessService.updateRole(editingRole._id, {
          name: editingRole.isSystem ? undefined : name,
          description: description || undefined,
          permissions: editingRole.isLocked ? undefined : permissionPayload,
        })
      }
      setModalOpen(false)
      await load()
    } catch (err) {
      setModalError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function deleteRole(role: RoleRecord) {
    if (!canManage || role.isSystem) return

    setDeleting(true)
    setError('')
    try {
      await accessService.deleteRole(role._id)
      setDeleteTarget(null)
      await load()
    } catch (err) {
      setDeleteTarget(null)
      setError(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const columns: Array<DataTableColumn<RoleRecord>> = [
    {
      id: 'name',
      header: 'Role',
      cell: (role) => (
        <TableName
          name={role.name}
          description={role.description || role.key}
          addon={
            <>
              {role.isLocked ? <Badge variant="locked" icon={<Lock className="size-3" />}>Locked</Badge> : null}
              {role.isSystem && !role.isLocked ? <Badge>System</Badge> : null}
              {!role.isSystem ? <Badge variant="muted">Custom</Badge> : null}
            </>
          }
        />
      ),
    },
    {
      id: 'permissions',
      header: 'Permissions',
      cell: (role) => role.permissions.length,
      className: 'w-32',
    },
    {
      id: 'type',
      header: 'Type',
      cell: (role) => (role.isSystem ? 'System' : 'Custom'),
      className: 'w-28',
    },
    createdAtColumn<RoleRecord>(),
    {
      id: 'actions',
      header: 'Actions',
      className: 'w-40',
      cell: (role) => (
        <div className="flex items-center gap-2" onClick={(event) => event.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canManage && role.isLocked}
            onClick={() => openEditModal(role)}
          >
            <Pencil className="size-3.5" />
            {role.isLocked ? 'View' : 'Edit'}
          </Button>
          {canManage && !role.isSystem ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Delete ${role.name}`}
              onClick={() => {
                setError('')
                setDeleteTarget(role)
              }}
            >
              <Trash2 className="size-3.5 text-danger" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ]

  const isLockedEdit = modalMode === 'edit' && Boolean(editingRole?.isLocked)

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Roles')]}
        icon={<Shield className="size-5" />}
        title="Roles & Permissions"
        description="System roles plus any custom permission bundles you add."
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canManage ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Create role
            </Button>
          ) : null
        }
      />

      <PageKpis loading={loading && roles.length === 0} items={kpis} />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={roles}
        getRowId={(role) => role._id}
        loading={loading}
        emptyIcon={<Shield className="size-5" />}
        emptyMessage="No roles found."
        onRowClick={(role) => openEditModal(role)}
      />

      <Drawer
        open={modalOpen}
        onClose={closeModal}
        width="xl"
        icon={<Shield className="size-5" />}
        title={modalMode === 'create' ? 'Create role' : `Edit ${editingRole?.name ?? 'role'}`}
        description={
          isLockedEdit
            ? 'Owner and Admin are locked. Permissions cannot be reduced.'
            : 'Assign known permission keys to this role.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" onClick={closeModal} disabled={saving}>
              Cancel
            </Button>
            {canManage && !isLockedEdit ? (
              <Button type="submit" form="role-form" disabled={saving} icon={<Check className="size-4" />}>
                {saving ? 'Saving…' : modalMode === 'create' ? 'Create role' : 'Save changes'}
              </Button>
            ) : null}
          </>
        }
      >
        <form id="role-form" className="space-y-4" onSubmit={onSubmit}>
          {modalError ? <Alert variant="error">{modalError}</Alert> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Role name" htmlFor="roleName">
              <Input
                leadingIcon={<Shield className="size-4" />}
                id="roleName"
                required
                disabled={isLockedEdit || (modalMode === 'edit' && editingRole?.isSystem)}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label="Description" htmlFor="roleDescription">
              <Input
                leadingIcon={<FileText className="size-4" />}
                id="roleDescription"
                disabled={isLockedEdit}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>
          </div>

          <PermissionPicker
            permissions={permissions}
            selectedKeys={selectedKeys}
            disabled={isLockedEdit || !canManage}
            onToggle={toggleKey}
          />
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && void deleteRole(deleteTarget)}
        icon={<Trash2 className="size-5" />}
        title="Delete role?"
        description={deleteTarget ? `"${deleteTarget.name}" will be removed.` : undefined}
        confirmLabel="Delete role"
        busyLabel="Deleting…"
        busy={deleting}
      >
        <p className="text-sm text-muted">
          Members on this role lose its permissions and need another role assigned.
        </p>
      </ConfirmDialog>
    </Stack>
  )
}
