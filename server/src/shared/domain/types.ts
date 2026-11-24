export type ObjectIdString = string;

export type PermissionScope = 'organization' | 'location' | 'assigned' | 'own';

export type MembershipStatus = 'invited' | 'active' | 'disabled';

export type UserStatus = 'active' | 'disabled';

export type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ApprovalLimitType = 'quote.discount' | 'change_order';

export type SystemRoleKey =
  | 'owner'
  | 'admin'
  | 'estimator'
  | 'project_manager'
  | 'site_supervisor'
  | 'field_staff'
  | 'finance'
  | 'designer'
  | 'design_manager'
  | 'architect';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface TokenPayload {
  sub: string;
  sid: string;
  typ: 'access' | 'refresh';
}

export interface PermissionGrant {
  permissionKey: string;
  scope: PermissionScope;
}

export interface EffectivePermission extends PermissionGrant {
  roleIds: string[];
  locationIds: string[];
}
