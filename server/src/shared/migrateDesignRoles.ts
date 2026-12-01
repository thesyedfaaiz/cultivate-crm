import { Types } from 'mongoose';
import { RoleModel } from '../modules/access/infrastructure/RoleModel.js';
import { MembershipModel } from '../modules/access/infrastructure/MembershipModel.js';
import { InviteModel } from '../modules/access/infrastructure/InviteModel.js';
import { ApprovalLimitModel } from '../modules/access/infrastructure/ApprovalLimitModel.js';

/**
 * Collapse legacy Architect into Design Manager (team lead).
 * Safe to run on every boot.
 *
 * - Architect-only orgs → rename role to Design Manager
 * - Orgs with both → move members/invites/limits onto Design Manager, soft-delete Architect
 */
export async function migrateDesignRoles() {
  const architects = await RoleModel.collection
    .find({ systemKey: 'architect', deletedAt: null })
    .project({ _id: 1, organizationId: 1, name: 1, key: 1 })
    .toArray();

  for (const architect of architects) {
    const organizationId = architect.organizationId as Types.ObjectId;
    const architectId = architect._id as Types.ObjectId;

    const designManager = await RoleModel.collection.findOne({
      organizationId,
      systemKey: 'design_manager',
      deletedAt: null,
    });

    if (!designManager) {
      await RoleModel.collection.updateOne(
        { _id: architectId },
        {
          $set: {
            systemKey: 'design_manager',
            key: 'design_manager',
            name: 'Design Manager',
            description:
              'Leads the design team: assigns staff, uploads drawings, and approves them for the client.',
          },
        },
      );
      continue;
    }

    const designManagerId = designManager._id as Types.ObjectId;

    await MembershipModel.updateMany(
      { organizationId, roleIds: architectId },
      { $addToSet: { roleIds: designManagerId } },
    );
    await MembershipModel.updateMany(
      { organizationId, roleIds: architectId },
      { $pull: { roleIds: architectId } },
    );

    await InviteModel.updateMany(
      { organizationId, roleIds: architectId },
      { $addToSet: { roleIds: designManagerId } },
    );
    await InviteModel.updateMany(
      { organizationId, roleIds: architectId },
      { $pull: { roleIds: architectId } },
    );

    const architectLimits = await ApprovalLimitModel.collection
      .find({ organizationId, roleId: architectId })
      .toArray();
    for (const limit of architectLimits) {
      const existing = await ApprovalLimitModel.collection.findOne({
        organizationId,
        roleId: designManagerId,
        limitType: limit.limitType,
      });
      if (existing) {
        await ApprovalLimitModel.collection.deleteOne({ _id: limit._id });
      } else {
        await ApprovalLimitModel.collection.updateOne(
          { _id: limit._id },
          { $set: { roleId: designManagerId } },
        );
      }
    }

    await RoleModel.collection.updateOne(
      { _id: architectId },
      {
        $set: {
          name: `Architect (deleted ${String(architectId).slice(-6)})`,
          key: `architect_deleted_${String(architectId).slice(-6)}`,
          deletedAt: new Date(),
        },
        $unset: { systemKey: '' },
      },
    );
  }

  // Ensure surviving Design Manager rows use the current label/description.
  await RoleModel.collection.updateMany(
    { systemKey: 'design_manager', deletedAt: null },
    {
      $set: {
        key: 'design_manager',
        name: 'Design Manager',
        description:
          'Leads the design team: assigns staff, uploads drawings, and approves them for the client.',
      },
    },
  );
}
