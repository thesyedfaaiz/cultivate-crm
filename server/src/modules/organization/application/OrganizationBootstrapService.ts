import { Types } from 'mongoose';
import { OrganizationModel } from '../infrastructure/OrganizationModel.js';
import { LocationModel } from '../infrastructure/LocationModel.js';
import { DivisionModel } from '../infrastructure/DivisionModel.js';
import { RoleModel } from '../../access/infrastructure/RoleModel.js';
import { MembershipModel } from '../../access/infrastructure/MembershipModel.js';
import { ApprovalLimitModel } from '../../access/infrastructure/ApprovalLimitModel.js';
import { SYSTEM_ROLE_DEFINITIONS } from '../../access/domain/permissionRegistry.js';
import { AppError } from '../../../shared/errors/AppError.js';
import { storedPhone } from '../../../shared/phone.js';

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export interface BootstrapLocationInput {
  name: string;
  code?: string;
  city?: string;
  state?: string;
  country?: string;
  isPrimary?: boolean;
}

export interface BootstrapOrganizationInput {
  name: string;
  legalName?: string;
  currency?: string;
  timezone?: string;
  primaryEmail?: string;
  primaryPhone?: string;
  locations: BootstrapLocationInput[];
  createdByUserId: string;
}

export class OrganizationBootstrapService {
  async createOrganizationWithDefaults(input: BootstrapOrganizationInput) {
    if (!input.locations.length) {
      throw AppError.badRequest('At least one location is required');
    }

    let slug = slugify(input.name);
    if (!slug) {
      slug = `company-${Date.now()}`;
    }

    const existingSlug = await OrganizationModel.exists({ slug });
    if (existingSlug) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const organization = await OrganizationModel.create({
      name: input.name.trim(),
      slug,
      legalName: input.legalName,
      currency: input.currency ?? 'USD',
      timezone: input.timezone ?? 'America/Chicago',
      primaryEmail: input.primaryEmail,
      primaryPhone: storedPhone(input.primaryPhone),
      createdByUserId: new Types.ObjectId(input.createdByUserId),
    });

    const locations = await LocationModel.insertMany(
      input.locations.map((location, index) => ({
        organizationId: organization._id,
        name: location.name.trim(),
        code: location.code?.trim().toUpperCase(),
        address: {
          city: location.city,
          state: location.state,
          country: location.country ?? 'US',
        },
        isPrimary: location.isPrimary ?? index === 0,
        isActive: true,
      })),
    );

    await DivisionModel.insertMany(
      ['Division A', 'Division B', 'Division C', 'Division D'].map((name, index) => ({
        organizationId: organization._id,
        name,
        code: `DIV-${String.fromCharCode(65 + index)}`,
        isActive: true,
      })),
    );

    const roles = await RoleModel.insertMany(
      SYSTEM_ROLE_DEFINITIONS.map((definition) => ({
        organizationId: organization._id,
        name: definition.name,
        key: definition.key,
        description: definition.description,
        isSystem: true,
        isLocked: definition.isLocked,
        systemKey: definition.key,
        permissions: definition.permissions.map((permission) => ({
          permissionKey: permission.key,
          scope: permission.scope,
        })),
      })),
    );

    const ownerRole = roles.find((role) => role.systemKey === 'owner');
    const adminRole = roles.find((role) => role.systemKey === 'admin');
    if (!ownerRole) {
      throw AppError.internal('Owner role failed to seed');
    }

    const membership = await MembershipModel.create({
      organizationId: organization._id,
      userId: new Types.ObjectId(input.createdByUserId),
      status: 'active',
      roleIds: [ownerRole._id],
      locationIds: locations.map((location) => location._id),
      isOwner: true,
      joinedAt: new Date(),
    });

    // Sensible default approval limits for non-owner/admin operational roles
    const defaultLimits = roles
      .filter((role) => role.systemKey && !['owner', 'admin'].includes(role.systemKey))
      .flatMap((role) => {
        const limits: Array<Record<string, unknown>> = [];
        if (role.systemKey === 'estimator') {
          limits.push({
            organizationId: organization._id,
            roleId: role._id,
            limitType: 'quote.discount',
            maxAmountCents: 50000,
            maxPercent: 10,
          });
        }
        if (role.systemKey === 'project_manager') {
          limits.push(
            {
              organizationId: organization._id,
              roleId: role._id,
              limitType: 'quote.discount',
              maxAmountCents: 100000,
              maxPercent: 15,
            },
            {
              organizationId: organization._id,
              roleId: role._id,
              limitType: 'change_order',
              maxAmountCents: 250000,
              maxPercent: 10,
            },
          );
        }
        return limits;
      });

    if (defaultLimits.length) {
      await ApprovalLimitModel.insertMany(defaultLimits);
    }

    return {
      organization,
      locations,
      roles,
      membership,
      ownerRole,
      adminRole,
    };
  }
}
