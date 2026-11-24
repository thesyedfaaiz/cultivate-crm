import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { connectDatabase, disconnectDatabase } from '../infrastructure/database/mongoose.js';
import { OrganizationModel } from '../modules/organization/infrastructure/OrganizationModel.js';
import { ServiceModel } from '../modules/catalog/infrastructure/ServiceModel.js';
import { MaterialModel } from '../modules/catalog/infrastructure/MaterialModel.js';
import { VendorModel } from '../modules/catalog/infrastructure/VendorModel.js';

const dataDir = path.resolve(process.cwd(), 'src/seed/client-catalog');

type ProjectType = 'landscaping' | 'hardscaping' | 'pool_spa' | 'maintenance';
type CatalogUnit = 'SF' | 'LF' | 'EA' | 'CY' | 'HR' | 'LS' | 'JOB';

interface ServiceSeed {
  name: string;
  workType: 'outdoor' | 'construction' | 'inspection';
  projectTypes: ProjectType[];
  unit: CatalogUnit;
  pricingMode: 'simple' | 'material';
  costPrice: number;
  sellPrice: number;
  isDesign: boolean;
  stages: unknown[];
  recipe?: unknown[];
  description?: string;
}

interface MaterialSeed {
  name: string;
  unit: CatalogUnit;
  manualCost: number;
}

interface VendorSeed {
  name: string;
  region?: string;
  notes?: string;
  freightAmount?: number;
  materials: string[];
}

function readFlag(name: string) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

function hasFlag(name: string) {
  return process.argv.includes(name);
}

async function readJson<T>(fileName: string): Promise<T> {
  const raw = await readFile(path.join(dataDir, fileName), 'utf8');
  return JSON.parse(raw) as T;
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

  const services = await readJson<ServiceSeed[]>('services.json');
  const materials = await readJson<MaterialSeed[]>('materials.json');
  const vendors = await readJson<VendorSeed[]>('vendors.json');
  const scopes = await readJson<ServiceSeed[]>('construction-scopes.json');
  const unpriced = [...services, ...scopes].filter((item) => item.sellPrice <= 0).length;
  if (unpriced > 0 && !hasFlag('--allow-zero-prices')) {
    console.error(
      `${unpriced} services still have a sell price of 0. Add the verified prices, then run this again. The catalog was not loaded.`,
    );
    await disconnectDatabase();
    process.exitCode = 1;
    return;
  }

  const organizationId = organization._id;

  let serviceCount = 0;
  for (const service of services) {
    const exists = await ServiceModel.exists({ organizationId, name: service.name, deletedAt: null });
    if (exists) continue;
    await ServiceModel.create({
      organizationId,
      name: service.name,
      workType: service.workType,
      projectTypes: service.projectTypes,
      unit: service.unit,
      pricingMode: service.pricingMode,
      description: service.description || undefined,
      costPrice: service.costPrice,
      sellPrice: service.sellPrice,
      recipe: [],
      stages: [],
      isDesign: service.isDesign,
      isActive: true,
    });
    serviceCount += 1;
  }

  let materialCount = 0;
  for (const material of materials) {
    const exists = await MaterialModel.exists({ organizationId, name: material.name, deletedAt: null });
    if (exists) continue;
    await MaterialModel.create({
      organizationId,
      name: material.name,
      defaultUnit: material.unit,
      manualCost: material.manualCost,
      isActive: true,
    });
    materialCount += 1;
  }

  const savedMaterials = await MaterialModel.find({ organizationId, deletedAt: null }).select('name').lean();
  const materialId = new Map(savedMaterials.map((item) => [item.name, item._id]));

  let vendorCount = 0;
  for (const vendor of vendors) {
    const exists = await VendorModel.exists({ organizationId, name: vendor.name, deletedAt: null });
    if (exists) continue;
    const links = vendor.materials.flatMap((name) => {
      const id = materialId.get(name);
      if (!id) return [];
      const material = materials.find((item) => item.name === name);
      return [
        {
          materialId: id,
          rate: material?.manualCost ?? 0,
          stock: 0,
          unit: material?.unit ?? 'EA',
          rateUpdatedAt: new Date(),
        },
      ];
    });
    await VendorModel.create({
      organizationId,
      name: vendor.name,
      region: vendor.region || undefined,
      notes: vendor.notes || undefined,
      freightAmount: vendor.freightAmount ?? 0,
      materials: links,
      isActive: true,
    });
    vendorCount += 1;
  }

  let constructionCount = 0;
  for (const scope of scopes) {
    const exists = await ServiceModel.exists({ organizationId, name: scope.name, deletedAt: null });
    if (exists) continue;
    await ServiceModel.create({
      organizationId,
      name: scope.name,
      workType: 'construction',
      projectTypes: [],
      unit: 'LS',
      pricingMode: 'simple',
      description: scope.description || undefined,
      costPrice: scope.costPrice,
      sellPrice: scope.sellPrice,
      recipe: [],
      stages: [],
      isDesign: false,
      isActive: true,
    });
    constructionCount += 1;
  }

  console.log(
    `Seeded ${serviceCount} services, ${constructionCount} construction scopes, ${materialCount} materials, and ${vendorCount} vendors for ${organization.name}.`,
  );
  console.log('The procurement cost book was left in cost-book.json.');

  await disconnectDatabase();
}

main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  await disconnectDatabase().catch(() => undefined);
  process.exitCode = 1;
});
