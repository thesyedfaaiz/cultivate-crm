import type { PermissionScope, SystemRoleKey } from '../../../shared/domain/types.js';

export interface PermissionDefinition {
  key: string;
  module: string;
  description: string;
  defaultScopes: PermissionScope[];
}

export interface SystemRoleDefinition {
  key: SystemRoleKey;
  name: string;
  description: string;
  isLocked: boolean;
  permissions: Array<{ key: string; scope: PermissionScope }>;
}

/**
 * Canonical permission keys. New modules append here.
 * Admins assign these keys to roles; they cannot invent unknown keys.
 */
export const PERMISSION_REGISTRY: PermissionDefinition[] = [
  // Organization & settings
  { key: 'org.view', module: 'organization', description: 'View company profile', defaultScopes: ['organization'] },
  { key: 'org.update', module: 'organization', description: 'Update company profile', defaultScopes: ['organization'] },
  { key: 'locations.view', module: 'organization', description: 'View locations', defaultScopes: ['organization', 'location'] },
  { key: 'locations.manage', module: 'organization', description: 'Create, update, and delete locations', defaultScopes: ['organization'] },
  { key: 'divisions.manage', module: 'organization', description: 'Manage divisions', defaultScopes: ['organization'] },
  { key: 'settings.view', module: 'organization', description: 'View settings', defaultScopes: ['organization'] },
  { key: 'settings.manage', module: 'organization', description: 'Manage company settings', defaultScopes: ['organization'] },

  // Identity & access
  { key: 'users.view', module: 'access', description: 'View team members', defaultScopes: ['organization', 'location'] },
  { key: 'users.invite', module: 'access', description: 'Invite team members', defaultScopes: ['organization', 'location'] },
  { key: 'users.manage', module: 'access', description: 'Update and disable team members', defaultScopes: ['organization'] },
  { key: 'roles.view', module: 'access', description: 'View roles', defaultScopes: ['organization'] },
  { key: 'roles.manage', module: 'access', description: 'Create and edit custom roles', defaultScopes: ['organization'] },
  { key: 'approvals.view', module: 'access', description: 'View approval queue', defaultScopes: ['organization', 'location'] },
  { key: 'approvals.decide', module: 'access', description: 'Approve or reject pending items', defaultScopes: ['organization'] },
  { key: 'approval_limits.manage', module: 'access', description: 'Configure approval limits', defaultScopes: ['organization'] },
  { key: 'audit.view', module: 'access', description: 'View audit log', defaultScopes: ['organization'] },

  // Clients (reserved for next Phase 1 slice)
  { key: 'clients.view', module: 'clients', description: 'View clients', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'clients.create', module: 'clients', description: 'Create clients', defaultScopes: ['organization', 'location'] },
  { key: 'clients.update', module: 'clients', description: 'Update clients', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'clients.portal_invite', module: 'clients', description: 'Manage client portal access', defaultScopes: ['organization', 'location'] },
  { key: 'leads.view', module: 'clients', description: 'View leads', defaultScopes: ['organization', 'location', 'own'] },
  { key: 'leads.manage', module: 'clients', description: 'Manage leads', defaultScopes: ['organization', 'location', 'own'] },

  // Catalog & quotes
  { key: 'catalog.view', module: 'catalog', description: 'View price sheet', defaultScopes: ['organization', 'location'] },
  { key: 'catalog.manage', module: 'catalog', description: 'Manage price sheet', defaultScopes: ['organization'] },
  { key: 'quotes.view', module: 'quotes', description: 'View quotes', defaultScopes: ['organization', 'location', 'assigned', 'own'] },
  { key: 'quotes.create', module: 'quotes', description: 'Create quotes', defaultScopes: ['organization', 'location'] },
  { key: 'quotes.update', module: 'quotes', description: 'Update quotes', defaultScopes: ['organization', 'location', 'own'] },
  { key: 'quotes.discount.apply', module: 'quotes', description: 'Apply discounts within limit', defaultScopes: ['organization', 'location'] },
  { key: 'quotes.send', module: 'quotes', description: 'Send quotes', defaultScopes: ['organization', 'location'] },

  // Contracts
  { key: 'contracts.view', module: 'contracts', description: 'View contracts', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'contracts.manage', module: 'contracts', description: 'Upload and manage contracts', defaultScopes: ['organization', 'location'] },
  { key: 'change_orders.manage', module: 'contracts', description: 'Create change orders within limit', defaultScopes: ['organization', 'location', 'assigned'] },

  // Projects
  { key: 'projects.view', module: 'projects', description: 'View projects', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'projects.manage', module: 'projects', description: 'Create and update projects', defaultScopes: ['organization', 'location'] },
  { key: 'projects.assign', module: 'projects', description: 'Assign staff to projects', defaultScopes: ['organization', 'location'] },
  { key: 'stages.manage', module: 'projects', description: 'Update stages inside a project service', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'tasks.view', module: 'projects', description: 'View tasks', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'tasks.manage', module: 'projects', description: 'Manage tasks', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'media.upload', module: 'projects', description: 'Upload progress media', defaultScopes: ['assigned'] },

  // Finance
  { key: 'payments.view', module: 'payments', description: 'View client, partner, and vendor payments', defaultScopes: ['organization', 'location'] },
  { key: 'payments.record', module: 'payments', description: 'Record client, partner, and vendor payments', defaultScopes: ['organization', 'location'] },
  { key: 'costs.view', module: 'payments', description: 'View expected and actual project service costs', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'costs.manage', module: 'payments', description: 'Record actual cost when a project service is complete', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'financials.view', module: 'payments', description: 'View margins and financial summaries', defaultScopes: ['organization', 'location'] },

  // Communications
  { key: 'communications.view', module: 'communications', description: 'View message logs', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'communications.send', module: 'communications', description: 'Send client updates', defaultScopes: ['organization', 'location', 'assigned'] },

  // Future modules (keys reserved)
  { key: 'vendors.view', module: 'vendors', description: 'View vendors', defaultScopes: ['organization', 'location'] },
  { key: 'vendors.manage', module: 'vendors', description: 'Manage vendors', defaultScopes: ['organization'] },
  { key: 'partners.view', module: 'partners', description: 'View subcontractors and designers', defaultScopes: ['organization', 'location'] },
  { key: 'partners.manage', module: 'partners', description: 'Manage subcontractors and designers', defaultScopes: ['organization'] },
  { key: 'drawings.view', module: 'drawings', description: 'View design files', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'drawings.upload', module: 'drawings', description: 'Upload design files', defaultScopes: ['assigned'] },
  { key: 'drawings.approve', module: 'drawings', description: 'Approve design files', defaultScopes: ['assigned'] },
  { key: 'reports.view', module: 'reports', description: 'View reports and dashboards', defaultScopes: ['organization', 'location'] },
  { key: 'dashboard.grid', module: 'reports', description: 'Command Center grid', defaultScopes: ['organization', 'location', 'assigned'] },
  { key: 'dashboard.analytical', module: 'reports', description: 'Command Center analytical view', defaultScopes: ['organization', 'location'] },
  { key: 'portal.access', module: 'portal', description: 'Access client portal', defaultScopes: ['own'] },
];

const allKeys = PERMISSION_REGISTRY.map((p) => p.key);

function grants(
  keys: string[],
  scope: PermissionScope = 'organization',
): Array<{ key: string; scope: PermissionScope }> {
  return keys.map((key) => ({ key, scope }));
}

const FULL_ORG = allKeys.filter((key) => key !== 'portal.access');
/** Owner decides the approval queue. Admin can see it and still runs the company. */
const ADMIN_KEYS = FULL_ORG.filter((key) => key !== 'approvals.decide');

/**
 * Starting grants for every company. Kept in step with Role access & rights.docx.
 * Partners are included so an estimator can price a subcontractor. Design Manager
 * stays so a design lead can assign work. Startup rewrites system roles to this set.
 */
export const SYSTEM_ROLE_DEFINITIONS: SystemRoleDefinition[] = [
  {
    key: 'owner',
    name: 'Owner',
    description: 'Full company control, including approvals and the full dashboard.',
    isLocked: true,
    permissions: grants(FULL_ORG, 'organization'),
  },
  {
    key: 'admin',
    name: 'Admin',
    description: 'Runs the company, users, and the price sheet. Cannot decide owner-level approvals.',
    isLocked: true,
    permissions: grants(ADMIN_KEYS, 'organization'),
  },
  {
    key: 'estimator',
    name: 'Estimator',
    description: 'Builds quotes and can see cost and profit. No settings or approvals.',
    isLocked: false,
    permissions: [
      ...grants(
        [
          'org.view',
          'locations.view',
          'catalog.view',
          'vendors.view',
          'partners.view',
          'dashboard.grid',
          'dashboard.analytical',
        ],
        'organization',
      ),
      ...grants(
        [
          'clients.view',
          'clients.create',
          'clients.update',
          'quotes.view',
          'quotes.create',
          'quotes.update',
          'quotes.discount.apply',
          'quotes.send',
        ],
        'location',
      ),
    ],
  },
  {
    key: 'project_manager',
    name: 'Project Manager',
    description: 'Runs clients, contracts, and projects. Enters actual cost and does not see profit.',
    isLocked: false,
    permissions: [
      ...grants(['org.view', 'locations.view', 'dashboard.grid', 'dashboard.analytical'], 'organization'),
      ...grants(
        [
          'clients.view',
          'clients.update',
          'clients.portal_invite',
          'contracts.view',
          'projects.view',
          'projects.manage',
          'projects.assign',
          'stages.manage',
          'tasks.view',
          'tasks.manage',
          'change_orders.manage',
          'communications.view',
          'communications.send',
          'media.upload',
          'costs.view',
          'costs.manage',
          'drawings.view',
          'drawings.approve',
        ],
        'location',
      ),
    ],
  },
  {
    key: 'client',
    name: 'Client',
    description: 'Read-only access to one client record through the portal.',
    isLocked: true,
    permissions: grants(['portal.access'], 'own'),
  },
  {
    key: 'site_supervisor',
    name: 'Site Supervisor',
    description: 'Updates stages, the punch list, and photos on assigned projects. No prices.',
    isLocked: false,
    permissions: [
      ...grants(['org.view', 'locations.view', 'dashboard.grid'], 'organization'),
      ...grants(
        ['projects.view', 'stages.manage', 'tasks.view', 'tasks.manage', 'media.upload', 'drawings.view'],
        'assigned',
      ),
    ],
  },
  {
    key: 'field_staff',
    name: 'Field Staff',
    description: 'Views assigned tasks and marks them done. No prices or client financials.',
    isLocked: false,
    permissions: [
      ...grants(['org.view', 'dashboard.grid'], 'organization'),
      ...grants(['projects.view', 'tasks.view', 'tasks.manage', 'drawings.view'], 'assigned'),
    ],
  },
  {
    key: 'finance',
    name: 'Finance',
    description: 'Contracts, payments, pipeline, and actual costs. Cannot edit quotes or the price sheet.',
    isLocked: false,
    permissions: [
      ...grants(
        [
          'org.view',
          'locations.view',
          'clients.view',
          'quotes.view',
          'contracts.view',
          'projects.view',
          'payments.view',
          'payments.record',
          'vendors.view',
          'costs.view',
          'costs.manage',
          'financials.view',
          'reports.view',
          'dashboard.grid',
          'dashboard.analytical',
        ],
        'organization',
      ),
    ],
  },
  {
    key: 'designer',
    name: 'Designer',
    description: 'Assigned projects only: design files and documents. No pricing.',
    isLocked: false,
    permissions: [
      ...grants(['org.view', 'locations.view', 'dashboard.grid'], 'organization'),
      ...grants(['projects.view', 'drawings.view', 'drawings.upload', 'media.upload'], 'assigned'),
    ],
  },
  {
    key: 'design_manager',
    name: 'Design Manager',
    description: 'Assigns the design team and approves drawings on office projects. No pricing.',
    isLocked: false,
    permissions: [
      ...grants(['org.view', 'locations.view', 'dashboard.grid'], 'organization'),
      ...grants(['projects.view', 'projects.assign', 'tasks.view', 'tasks.manage'], 'location'),
      ...grants(['drawings.view', 'drawings.upload', 'drawings.approve', 'media.upload'], 'location'),
    ],
  },
];

export function getPermissionDefinition(key: string) {
  return PERMISSION_REGISTRY.find((item) => item.key === key);
}

export function assertKnownPermissionKeys(keys: string[]) {
  const unknown = keys.filter((key) => !PERMISSION_REGISTRY.some((item) => item.key === key));
  if (unknown.length) {
    throw new Error(`Unknown permission keys: ${unknown.join(', ')}`);
  }
}

/** Wider scope wins when merging duplicate permission keys. */
const SCOPE_RANK: Record<PermissionScope, number> = {
  organization: 4,
  location: 3,
  assigned: 2,
  own: 1,
};

export function mergePermissionScopes(a: PermissionScope, b: PermissionScope): PermissionScope {
  return SCOPE_RANK[a] >= SCOPE_RANK[b] ? a : b;
}
