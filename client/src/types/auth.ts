export type PermissionScope = 'organization' | 'location' | 'assigned' | 'own'

export interface PermissionGrant {
  permissionKey: string
  scope: PermissionScope
  roleIds: string[]
  locationIds: string[]
}

export interface AuthUser {
  id: string
  email: string
  firstName: string
  lastName: string
  phone?: string
  avatarUrl?: string
  status: string
}

export interface AuthOrganization {
  id: string
  name: string
  slug: string
  currency: string
  timezone: string
}

export interface AuthMembership {
  id: string
  isOwner: boolean
  roleIds: string[]
  locationIds: string[]
}

export interface AuthLocation {
  id: string
  name: string
  code?: string
  isPrimary?: boolean
  city?: string
  state?: string
}

export interface AuthOrgMembership {
  membershipId: string
  organizationId: string
  organizationName: string
  organizationSlug: string
  isOwner: boolean
}

export interface SessionPayload {
  user: AuthUser
  organization: AuthOrganization | null
  membership: AuthMembership
  permissions: PermissionGrant[]
  locations: AuthLocation[]
  memberships: AuthOrgMembership[]
  accessToken?: string
}

export interface PermissionDefinition {
  key: string
  module: string
  description: string
  defaultScopes: PermissionScope[]
}

export interface RoleRecord {
  _id: string
  name: string
  key: string
  description?: string
  isSystem: boolean
  isLocked: boolean
  systemKey?: string
  permissions: Array<{ permissionKey: string; scope: PermissionScope }>
}

export interface LocationRecord {
  _id: string
  name: string
  code?: string
  phone?: string
  email?: string
  isPrimary?: boolean
  isActive?: boolean
  address?: {
    line1?: string
    line2?: string
    city?: string
    state?: string
    postalCode?: string
    country?: string
  }
}

export interface MemberRecord {
  _id: string
  status: string
  isOwner: boolean
  title?: string
  userId: {
    _id: string
    firstName: string
    lastName: string
    email: string
    phone?: string
    status: string
    lastLoginAt?: string
  }
  roleIds: Array<{ _id: string; name: string; key: string; systemKey?: string }>
  locationIds: Array<{ _id: string; name: string; code?: string }>
}

export interface ApprovalLimitRecord {
  _id: string
  limitType: 'quote.discount' | 'change_order'
  maxAmountCents?: number | null
  maxPercent?: number | null
  isActive: boolean
  roleId: { _id: string; name: string; key: string; systemKey?: string }
}

export interface AuditRecord {
  _id: string
  action: string
  resourceType: string
  resourceId?: string
  summary: string
  createdAt: string
  actorUserId?: {
    firstName: string
    lastName: string
    email: string
  }
}
