/**
 * Creates / updates the Cultivate World owner tenant and loads the full client catalog.
 *
 * Usage:
 *   npm run seed:world -- --env-file .env
 *   npm run seed:world -- --env-file .env.prod --refresh-prices
 */
import { config as loadEnv } from 'dotenv';
import path from 'node:path';

function readFlag(name: string) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function hasFlag(name: string) {
  return process.argv.includes(name);
}

const envFile = readFlag('--env-file') ?? '.env';
loadEnv({ path: path.resolve(process.cwd(), envFile), override: true });

const ORG_NAME = 'Cultivate World';
const OWNER_EMAIL = 'ops.cultivateworld@gmail.com';
const OWNER_PASSWORD = 'Password@123';
const OWNER_FIRST = 'Ops';
const OWNER_LAST = 'Cultivate';

async function main() {
  const { connectDatabase, disconnectDatabase } = await import(
    '../infrastructure/database/mongoose.js'
  );
  const { UserModel } = await import('../modules/identity/infrastructure/UserModel.js');
  const { OrganizationModel } = await import(
    '../modules/organization/infrastructure/OrganizationModel.js'
  );
  const { MembershipModel } = await import('../modules/access/infrastructure/MembershipModel.js');
  const { RoleModel } = await import('../modules/access/infrastructure/RoleModel.js');
  const { LocationModel } = await import(
    '../modules/organization/infrastructure/LocationModel.js'
  );
  const { OrganizationBootstrapService } = await import(
    '../modules/organization/application/OrganizationBootstrapService.js'
  );
  const { hashPassword } = await import('../infrastructure/security/password.js');
  const { seedClientCatalogForOrg } = await import('./seedClientCatalogLib.js');

  await connectDatabase();

  const passwordHash = await hashPassword(OWNER_PASSWORD);
  let user = await UserModel.findOne({ email: OWNER_EMAIL });
  if (!user) {
    user = await UserModel.create({
      email: OWNER_EMAIL,
      passwordHash,
      firstName: OWNER_FIRST,
      lastName: OWNER_LAST,
      status: 'active',
      emailVerifiedAt: new Date(),
    });
    console.log(`Created user ${OWNER_EMAIL}`);
  } else {
    user.passwordHash = passwordHash;
    user.firstName = OWNER_FIRST;
    user.lastName = OWNER_LAST;
    user.status = 'active';
    if (!user.emailVerifiedAt) user.emailVerifiedAt = new Date();
    await user.save();
    console.log(`Updated user ${OWNER_EMAIL} (password reset)`);
  }

  let organization = await OrganizationModel.findOne({
    name: ORG_NAME,
    status: 'active',
  });

  if (!organization) {
    const bootstrap = new OrganizationBootstrapService();
    const created = await bootstrap.createOrganizationWithDefaults({
      name: ORG_NAME,
      legalName: 'Cultivate World LLC',
      currency: 'USD',
      timezone: 'America/Los_Angeles',
      primaryEmail: OWNER_EMAIL,
      primaryPhone: '+18182942477',
      createdByUserId: String(user._id),
      locations: [
        {
          name: 'Porter Ranch HQ',
          code: 'PR',
          city: 'Porter Ranch',
          state: 'CA',
          country: 'US',
          isPrimary: true,
        },
      ],
    });
    organization = created.organization;
    console.log(`Created organization ${ORG_NAME}`);
  } else {
    console.log(`Using existing organization ${ORG_NAME}`);
    const ownerRole = await RoleModel.findOne({
      organizationId: organization._id,
      systemKey: 'owner',
      deletedAt: null,
    });
    if (!ownerRole) {
      throw new Error('Owner role missing on existing organization');
    }
    const locations = await LocationModel.find({
      organizationId: organization._id,
      deletedAt: null,
    }).select('_id');
    const membership = await MembershipModel.findOne({
      organizationId: organization._id,
      userId: user._id,
    });
    if (!membership) {
      await MembershipModel.create({
        organizationId: organization._id,
        userId: user._id,
        status: 'active',
        roleIds: [ownerRole._id],
        locationIds: locations.map((item) => item._id),
        isOwner: true,
        joinedAt: new Date(),
      });
      console.log('Attached owner membership');
    } else {
      membership.status = 'active';
      membership.isOwner = true;
      if (!membership.roleIds.some((id) => String(id) === String(ownerRole._id))) {
        membership.roleIds.push(ownerRole._id);
      }
      await membership.save();
    }
  }

  const catalog = await seedClientCatalogForOrg(organization._id, {
    refreshPrices: hasFlag('--refresh-prices'),
  });

  console.log(
    JSON.stringify(
      {
        envFile,
        mongoDb: process.env.MONGODB_URI?.split('/').pop()?.split('?')[0],
        organizationId: String(organization._id),
        email: OWNER_EMAIL,
        catalog,
      },
      null,
      2,
    ),
  );

  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  try {
    const { disconnectDatabase } = await import('../infrastructure/database/mongoose.js');
    await disconnectDatabase();
  } catch {
    /* ignore */
  }
  process.exitCode = 1;
});
