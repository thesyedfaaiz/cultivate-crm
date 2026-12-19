import type {
  ApprovalLimitRecord,
  ApprovalRequestRecord,
  AuditRecord,
  InviteRecord,
  MemberRecord,
  PermissionDefinition,
  RoleRecord,
} from '../types/auth'
import { del, get, patch, post, put, query } from './http'
import type { Page, PageParams } from './pagination'
import type {
  AccessService,
  ApprovalDecision,
  ApprovalLimitPayload,
  ApprovalListParams,
  InvitePayload,
  RolePayload,
  UpdateMembershipPayload,
} from './access.types'

export const accessApi: AccessService = {
  listMembers(params: PageParams = {}) {
    return get<Page<MemberRecord>>(`/access/members${query(params)}`)
  },
  listAssignees() {
    return get<MemberRecord[]>('/access/assignees')
  },
  listInvites(params: PageParams = {}) {
    return get<Page<InviteRecord>>(`/access/invites${query(params)}`)
  },
  createInvite(payload: InvitePayload) {
    return post<InviteRecord>('/access/invites', payload)
  },
  updateMembership(membershipId: string, payload: UpdateMembershipPayload) {
    return patch<MemberRecord>(`/access/members/${membershipId}`, payload)
  },
  listRoles() {
    return get<RoleRecord[]>('/access/roles')
  },
  listPermissions() {
    return get<PermissionDefinition[]>('/access/permissions')
  },
  createRole(payload: RolePayload) {
    return post<RoleRecord>('/access/roles', payload)
  },
  updateRole(roleId: string, payload: RolePayload) {
    return patch<RoleRecord>(`/access/roles/${roleId}`, payload)
  },
  async deleteRole(roleId: string) {
    await del<unknown>(`/access/roles/${roleId}`)
  },
  listApprovalLimits() {
    return get<ApprovalLimitRecord[]>('/access/approval-limits')
  },
  upsertApprovalLimit(payload: ApprovalLimitPayload) {
    return put<ApprovalLimitRecord>('/access/approval-limits', payload)
  },
  listApprovals(params: ApprovalListParams = {}) {
    return get<Page<ApprovalRequestRecord>>(`/access/approvals${query(params)}`)
  },
  decideApproval(approvalId: string, payload: ApprovalDecision) {
    return post<ApprovalRequestRecord>(`/access/approvals/${approvalId}/decide`, payload)
  },
  listAudit(params: PageParams = {}) {
    return get<Page<AuditRecord>>(`/access/audit${query(params)}`)
  },
}
