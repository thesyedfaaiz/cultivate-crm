import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Field,
  Input,
  Modal,
  PageHeader,
  Stack,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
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
              <label
                key={permission.key}
                className="flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  className="mt-1 accent-brand-500"
                  disabled={disabled}
                  checked={selectedKeys.includes(permission.key)}
                  onChange={() => onToggle(permission.key)}
                />
                <span>
                  <strong className="block text-sm">{permission.key}</strong>
                  <span className="text-sm text-muted">{permission.description}</span>
                </span>
              </label>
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

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<RoleModalMode>('create')
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])

  async function load() {
    setLoading(true)
    try {
      const [rolesRes, permissionsRes] = await Promise.all([
        api.get<{ success: boolean; data: RoleRecord[] }>('/access/roles'),
        api.get<{ success: boolean; data: PermissionDefinition[] }>('/access/permissions'),
      ])
      setRoles(rolesRes.data.data)
      setPermissions(permissionsRes.data.data)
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
        await api.post('/access/roles', {
          name,
          description: description || undefined,
          permissions: permissionPayload,
        })
      } else if (editingRole) {
        await api.patch(`/access/roles/${editingRole._id}`, {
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
    const confirmed = window.confirm(`Delete role "${role.name}"?`)
    if (!confirmed) return

    setError('')
    try {
      await api.delete(`/access/roles/${role._id}`)
      await load()
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  const columns: Array<DataTableColumn<RoleRecord>> = [
    {
      id: 'name',
      header: 'Role',
      cell: (role) => (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <strong>{role.name}</strong>
            {role.isLocked ? <Badge variant="locked">Locked</Badge> : null}
            {role.isSystem && !role.isLocked ? <Badge>System</Badge> : null}
            {!role.isSystem ? <Badge variant="muted">Custom</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted">{role.description || role.key}</p>
        </div>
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
              onClick={() => void deleteRole(role)}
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
        title="Roles & Permissions"
        description="Default roles ship with every company. Create custom roles or edit permission bundles in a modal."
        actions={
          canManage ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="size-4" />
              Create role
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}

      <DataTable
        columns={columns}
        data={roles}
        getRowId={(role) => role._id}
        loading={loading}
        emptyMessage="No roles found."
        onRowClick={(role) => openEditModal(role)}
      />

      <Modal
        open={modalOpen}
        onClose={closeModal}
        size="xl"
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
              <Button type="submit" form="role-form" disabled={saving}>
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
                id="roleName"
                required
                disabled={isLockedEdit || (modalMode === 'edit' && editingRole?.isSystem)}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label="Description" htmlFor="roleDescription">
              <Input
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
      </Modal>
    </Stack>
  )
}
