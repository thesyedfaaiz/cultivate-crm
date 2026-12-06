/**
 * Creates one company and loads the client catalog from src/seed/base.
 * Does not wipe. Refuses when the company name or owner email already exists.
 *
 * From server/:
 *   npm run seed:company
 *   npm run seed:company -- --name "Test Company" --email test.cultivateworld@gmail.com --first Test --last Owner
 *   npm run seed:company -- .env.prod --confirm-prod
 *
 * The default company is Cultivate World. The password is never printed.
 */
import mongoose from 'mongoose';
import { ConsoleNotificationAdapter } from '../infrastructure/notifications/NotificationPort.js';
import { hashPassword, verifyPassword } from '../infrastructure/security/password.js';
import { PermissionResolver } from '../modules/access/application/PermissionResolver.js';
import { AuditService } from '../modules/audit/application/AuditService.js';
import { CommunicationService } from '../modules/communications/application/CommunicationService.js';
import { MessageTemplateModel } from '../modules/communications/infrastructure/MessageTemplateModel.js';
import { UserModel } from '../modules/identity/infrastructure/UserModel.js';
import { OrganizationModel } from '../modules/organization/infrastructure/OrganizationModel.js';
import { LocationModel } from '../modules/organization/infrastructure/LocationModel.js';
import { OrganizationBootstrapService } from '../modules/organization/application/OrganizationBootstrapService.js';
import { applyBaseSeed, assertBaseSeed, loadBaseSeed } from './seedBase.js';
import {
  assertDatabase,
  connectDatabase,
  databaseName,
  loadSeedEnv,
  readFlag,
  safeMessage,
} from './seedDb.js';

const DEFAULT_NAME = 'Cultivate World';
const DEFAULT_EMAIL = 'ops.cultivateworld@gmail.com';
const OWNER_PASSWORD = 'Password@123';

const envFile = loadSeedEnv();

function placeFor(name: string) {
  if (name === 'Porter Ranch HQ') return { city: 'Porter Ranch', state: 'CA', country: 'US' };
  if (name === 'Dubai') return { city: 'Dubai', state: '', country: 'AE' };
  return { city: name, state: 'CA', country: 'US' };
}

async function main() {
  const name = (readFlag('--name') ?? DEFAULT_NAME).trim();
  const email = (readFlag('--email') ?? (name === DEFAULT_NAME ? DEFAULT_EMAIL : '')).trim().toLowerCase();
  const firstName = (readFlag('--first') ?? (name === DEFAULT_NAME ? 'Ops' : '')).trim();
  const lastName = (readFlag('--last') ?? (name === DEFAULT_NAME ? 'Cultivate' : '')).trim();
  if (!name) throw new Error('Pass --name');
  if (!email) throw new Error('Pass --email for this company');
  if (!firstName || !lastName) throw new Error('Pass --first and --last for this owner');

  const legalName = readFlag('--legal') ?? (name === DEFAULT_NAME ? 'Cultivate World LLC' : name);
  const primaryPhone = readFlag('--phone') ?? (name === DEFAULT_NAME ? '+18182942477' : undefined);

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error(`MONGODB_URI missing in ${envFile}`);
  const dbName = databaseName(uri);
  assertDatabase(dbName, envFile, 'seed');

  const data = await loadBaseSeed();
  assertBaseSeed(data);

  console.log(`Company seed from ${envFile}`);
  console.log(`Connecting to database: ${dbName}`);
  await connectDatabase(uri);

  const existingOrg = await OrganizationModel.findOne({ name }).select('_id').lean();
  if (existingOrg) throw new Error(`Company "${name}" already exists in this database.`);
  const existingUser = await UserModel.findOne({ email }).select('_id').lean();
  if (existingUser) throw new Error(`Owner email ${email} already exists in this database.`);

  const passwordHash = await hashPassword(OWNER_PASSWORD);
  const user = await UserModel.create({
    email,
    passwordHash,
    firstName,
    lastName,
    status: 'active',
    emailVerifiedAt: new Date(),
  });
  const passwordOk = await verifyPassword(OWNER_PASSWORD, user.passwordHash);
  if (!passwordOk) throw new Error('Owner password could not be verified');

  const bootstrap = new OrganizationBootstrapService();
  const created = await bootstrap.createOrganizationWithDefaults({
    name,
    legalName,
    currency: 'USD',
    timezone: 'America/Los_Angeles',
    primaryEmail: email,
    primaryPhone,
    createdByUserId: String(user._id),
    locations: data.locations.map((location) => ({
      name: location.name,
      code: location.code,
      ...placeFor(location.name),
      isPrimary: location.name === 'Porter Ranch HQ',
    })),
  });

  const offices = new Map<string, mongoose.Types.ObjectId>();
  for (const location of created.locations) {
    const seed = data.locations.find((item) => item.name === location.name);
    const place = placeFor(location.name);
    await LocationModel.updateOne(
      { _id: location._id },
      {
        $set: {
          timezone: seed?.timezone ?? 'America/Los_Angeles',
          isPrimary: location.name === 'Porter Ranch HQ',
          'address.city': place.city,
          'address.state': place.state,
          'address.country': place.country,
        },
      },
    );
    offices.set(location.name, location._id);
  }

  const catalog = await applyBaseSeed(created.organization._id, data, offices);
  const communications = new CommunicationService(
    new PermissionResolver(),
    new AuditService(),
    new ConsoleNotificationAdapter(),
  );
  await communications.ensureTemplates(String(created.organization._id));
  const templates = await MessageTemplateModel.countDocuments({
    organizationId: created.organization._id,
  });
  const companies = await OrganizationModel.countDocuments();

  console.log(
    JSON.stringify(
      {
        database: dbName,
        organization: name,
        owner: email,
        companies,
        offices: offices.size,
        roles: created.roles.length,
        templates,
        ...catalog,
      },
      null,
      2,
    ),
  );
  console.log('Company seed is ready.');
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(safeMessage(error));
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
