import type {
  ApprovalLimitRecord,
  ApprovalRequestRecord,
  AuditRecord,
  InviteRecord,
  MemberRecord,
  PermissionDefinition,
  RoleRecord,
} from '../types/auth'
import type { Page, PageParams } from './pagination'

export interface InvitePayload {
  email: string
  firstName?: string
  lastName?: string
  phone?: string
  roleIds: string[]
  locationIds: string[]
}

export interface RolePayload {
  name?: string
  description?: string
  permissions?: Array<{ permissionKey: string; scope: string }>
}

export interface ApprovalDecision {
  decision: 'approved' | 'rejected'
  decisionNote?: string
}

export interface ApprovalListParams extends PageParams {
  status?: string
  resourceType?: string
}

export interface ApprovalLimitPayload {
  roleId: string
  limitType: 'quote.discount' | 'change_order'
  maxAmountCents: number | null
  maxPercent: number | null
  isActive: boolean
}

export interface AccessService {
  listMembers(params?: PageParams): Promise<Page<MemberRecord>>
  listAssignees(): Promise<MemberRecord[]>
  listInvites(params?: PageParams): Promise<Page<InviteRecord>>
  createInvite(payload: InvitePayload): Promise<InviteRecord>
  listRoles(): Promise<RoleRecord[]>
  listPermissions(): Promise<PermissionDefinition[]>
  createRole(payload: RolePayload): Promise<RoleRecord>
  updateRole(roleId: string, payload: RolePayload): Promise<RoleRecord>
  deleteRole(roleId: string): Promise<void>
  listApprovalLimits(): Promise<ApprovalLimitRecord[]>
  upsertApprovalLimit(payload: ApprovalLimitPayload): Promise<ApprovalLimitRecord>
  listApprovals(params?: ApprovalListParams): Promise<Page<ApprovalRequestRecord>>
  decideApproval(approvalId: string, payload: ApprovalDecision): Promise<ApprovalRequestRecord>
  listAudit(params?: PageParams): Promise<Page<AuditRecord>>
}
