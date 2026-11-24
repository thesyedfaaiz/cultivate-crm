import { connectDatabase, disconnectDatabase } from '../infrastructure/database/mongoose.js';
import { OrganizationModel } from '../modules/organization/infrastructure/OrganizationModel.js';
import { seedClientCatalogForOrg } from './seedClientCatalogLib.js';

function readFlag(name: string) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function hasFlag(name: string) {
  return process.argv.includes(name);
}

async function main() {
  const orgName = readFlag('--org')?.trim();
  if (!orgName) {
    console.error('Pass the company name: npm run seed:client -- --org "Company Name"');
    process.exitCode = 1;
    return;
  }

  await connectDatabase();
  const organization = await OrganizationModel.findOne({ name: orgName, status: 'active' });
  if (!organization) {
    const names = await OrganizationModel.find({ status: 'active' }).select('name').lean();
    console.error(`No active company named "${orgName}".`);
    console.error(names.length ? `Companies: ${names.map((item) => item.name).join(', ')}` : 'No companies exist yet.');
    await disconnectDatabase();
    process.exitCode = 1;
    return;
  }

  const result = await seedClientCatalogForOrg(organization._id, {
    refreshPrices: hasFlag('--refresh-prices'),
  });

  console.log(
    `Seeded catalog for ${organization.name}: +${result.serviceCount} services, +${result.constructionCount} scopes, +${result.materialCount} materials, +${result.vendorCount} vendors` +
      (hasFlag('--refresh-prices')
        ? ` (updated ${result.serviceUpdated + result.constructionUpdated} services, ${result.materialUpdated} materials)`
        : ''),
  );

  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  await disconnectDatabase().catch(() => undefined);
  process.exitCode = 1;
});
