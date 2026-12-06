import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Types } from 'mongoose';
import { ServiceModel } from '../modules/catalog/infrastructure/ServiceModel.js';
import { MaterialModel } from '../modules/catalog/infrastructure/MaterialModel.js';
import { VendorModel } from '../modules/catalog/infrastructure/VendorModel.js';
import { LocationModel } from '../modules/organization/infrastructure/LocationModel.js';
import { MessageTemplateModel } from '../modules/communications/infrastructure/MessageTemplateModel.js';

const dataDir = path.resolve(process.cwd(), 'src/seed/client-catalog');

type ProjectType = 'landscaping' | 'hardscaping' | 'pool_spa' | 'maintenance';
type ServiceCatalogUnit = 'SF' | 'LF' | 'EA' | 'CY' | 'HR' | 'LS' | 'JOB';
type MaterialCatalogUnit =
  | ServiceCatalogUnit
  | 'TON'
  | 'BAG'
  | 'ROLL'
  | 'GAL'
  | 'BOX'
  | 'LB'
  | 'CF';
export interface ServiceSeed {
  name: string;
  workType: 'outdoor' | 'construction' | 'inspection';
  projectTypes: ProjectType[];
  unit: ServiceCatalogUnit;
  pricingMode: 'simple' | 'material';
  costPrice: number;
  sellPrice: number;
  isDesign: boolean;
  stages?: Array<{ name: string; weight: number; sortOrder?: number }>;
  recipe?: unknown[];
  description?: string;
}

interface MaterialSeed {
  name: string;
  unit: MaterialCatalogUnit;
  manualCost: number;
}

/** Prefer realistic buy units when seed JSON still uses a coarse fallback. */
function preferMaterialUnit(name: string, unit: MaterialCatalogUnit): MaterialCatalogUnit {
  const label = name.toLowerCase();
  if (/\b(pea gravel|river rock|crushed rock|crushed stone|base rock|class (ii|2))\b/.test(label)) {
    return 'TON';
  }
  if (/\b(landscape fabric|weed barrier|filter fabric|erosion blanket|sod roll)\b/.test(label)) {
    return 'ROLL';
  }
  if (/\b(fertilizer|soil amendment bag|polymeric sand)\b/.test(label)) {
    return 'BAG';
  }
  if (/\b(sealer|sealant|primer|stain|paint|herbicide|pre-emergent)\b/.test(label)) {
    return 'GAL';
  }
  if (/\b(fastener|screw|nail|clip|spacer)s?\b/.test(label) && /\bbox\b/.test(label)) {
    return 'BOX';
  }
  if (/\b(tie wire|rebar wire|binding wire)\b/.test(label)) {
    return 'LB';
  }
  if (/\b(spray foam|expanding foam)\b/.test(label)) {
    return 'CF';
  }
  return unit;
}

const EXTRA_MATERIAL_UNITS: MaterialSeed[] = [
  { name: 'Landscape Fabric (Weed Barrier)', unit: 'ROLL', manualCost: 48 },
  { name: 'Slow-Release Fertilizer', unit: 'BAG', manualCost: 32 },
  { name: 'Concrete / Paver Sealer', unit: 'GAL', manualCost: 42 },
  { name: 'Deck Fastener Assortment', unit: 'BOX', manualCost: 28 },
  { name: 'Rebar Tie Wire', unit: 'LB', manualCost: 4.5 },
  { name: 'Expanding Spray Foam', unit: 'CF', manualCost: 9.5 },
  { name: '3/4 in Crushed Rock', unit: 'TON', manualCost: 55 },
];

interface VendorSeed {
  name: string;
  region?: string;
  notes?: string;
  freightAmount?: number;
  materials: string[];
}

const DEFAULT_TEMPLATES = [
  {
    key: 'stage-started',
    name: 'Stage started',
    when: 'A stage moves to in progress',
    audience: 'client',
    sms: false,
    email: true,
    enabled: false,
    body: 'Hi {clientName}, {stage} has started on {project}. We will update you when this stage is finished.',
  },
  {
    key: 'stage-done',
    name: 'Stage finished',
    when: 'A stage is marked done',
    audience: 'client',
    sms: false,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {stage} is complete on {project}. The next step is on the schedule.',
  },
  {
    key: 'project-complete',
    name: 'Project complete',
    when: 'The project is closed',
    audience: 'client',
    sms: false,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, {project} is complete. Thank you for choosing us.',
  },
  {
    key: 'payment-reminder',
    name: 'Payment reminder',
    when: 'A payment is due or overdue',
    audience: 'client',
    sms: true,
    email: true,
    enabled: true,
    body: 'Hi {clientName}, a payment of {amount} for {project} is {status}. The due date is {date}.',
  },
  {
    key: 'staff-approval-required',
    name: 'Approval required',
    when: 'A quote or change order needs approval',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Approval needed on {project}: {status}. Open the approvals queue in Cultivate CRM.',
  },
  {
    key: 'staff-payment-received',
    name: 'Payment received',
    when: 'A payment is recorded',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Payment of {amount} recorded for {project} ({clientName}).',
  },
  {
    key: 'staff-payment-due',
    name: 'Payment due',
    when: 'A payment is due or overdue',
    audience: 'staff',
    sms: true,
    email: true,
    enabled: true,
    body: 'Payment of {amount} for {project} ({clientName}) is {status}. Due {date}.',
  },
  {
    key: 'staff-project-risk-schedule',
    name: 'Schedule risk',
    when: 'An open stage is past its planned due date',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Schedule risk on {project}: {stage} is past due ({date}).',
  },
  {
    key: 'staff-project-risk-money',
    name: 'Money risk',
    when: 'Payments exceed value or balance is overdue',
    audience: 'staff',
    sms: false,
    email: true,
    enabled: true,
    body: 'Money risk on {project} ({clientName}): {status}. Amount {amount}. Due {date}.',
  },
];

interface RecipeSeedItem {
  materialName: string;
  qtyPerUnit: number;
  wastagePercent?: number;
}

interface MaterialRecipesFile {
  [serviceName: string]: { recipe: RecipeSeedItem[] } | string | undefined;
}

function defaultStages(service: ServiceSeed) {
  if (service.stages?.length) return service.stages;
  if (service.isDesign) {
    return [
      { name: 'Concept', weight: 30, sortOrder: 0 },
      { name: 'Revisions', weight: 40, sortOrder: 1 },
      { name: 'Final package', weight: 30, sortOrder: 2 },
    ];
  }
  if (service.workType === 'construction') {
    return [
      { name: 'Prep', weight: 20, sortOrder: 0 },
      { name: 'Build', weight: 60, sortOrder: 1 },
      { name: 'Finish', weight: 20, sortOrder: 2 },
    ];
  }
  return [
    { name: 'Mobilization', weight: 15, sortOrder: 0 },
    { name: 'Installation', weight: 70, sortOrder: 1 },
    { name: 'Punch / cleanup', weight: 15, sortOrder: 2 },
  ];
}

async function readJson<T>(fileName: string): Promise<T> {
  const raw = await readFile(path.join(dataDir, fileName), 'utf8');
  return JSON.parse(raw) as T;
}

export async function seedClientCatalogForOrg(
  organizationId: Types.ObjectId,
  options?: { refreshPrices?: boolean },
) {
  const services = await readJson<ServiceSeed[]>('services.json');
  const materials = await readJson<MaterialSeed[]>('materials.json');
  const vendors = await readJson<VendorSeed[]>('vendors.json');
  const scopes = await readJson<ServiceSeed[]>('construction-scopes.json');
  const recipeFile = await readJson<MaterialRecipesFile>('material-recipes.json');

  let materialCount = 0;
  let materialUpdated = 0;
  const catalogMaterials = [...materials, ...EXTRA_MATERIAL_UNITS];
  for (const material of catalogMaterials) {
    const defaultUnit = preferMaterialUnit(material.name, material.unit);
    const existing = await MaterialModel.findOne({
      organizationId,
      name: material.name,
      deletedAt: null,
    });
    if (existing) {
      if (options?.refreshPrices) {
        existing.manualCost = material.manualCost;
        existing.defaultUnit = defaultUnit;
        await existing.save();
        materialUpdated += 1;
      }
      continue;
    }
    await MaterialModel.create({
      organizationId,
      name: material.name,
      defaultUnit,
      manualCost: material.manualCost,
      isActive: true,
    });
    materialCount += 1;
  }

  const savedMaterials = await MaterialModel.find({ organizationId, deletedAt: null })
    .select('name defaultUnit manualCost')
    .lean();
  const materialByName = new Map(
    savedMaterials.map((item) => [
      item.name,
      {
        id: item._id,
        unit: item.defaultUnit || 'EA',
        manualCost: item.manualCost ?? 0,
      },
    ]),
  );
  const materialId = new Map(
    [...materialByName.entries()].map(([name, value]) => [name, value.id]),
  );

  function buildRecipe(serviceName: string) {
    const entry = recipeFile[serviceName];
    if (!entry || typeof entry === 'string' || !entry.recipe?.length) return [];
    return entry.recipe.flatMap((item) => {
      const material = materialByName.get(item.materialName);
      if (!material) {
        console.warn(`Recipe material missing for ${serviceName}: ${item.materialName}`);
        return [];
      }
      return [
        {
          materialId: material.id,
          materialName: item.materialName,
          qtyPerUnit: item.qtyPerUnit,
          materialUnit: material.unit,
          wastagePercent: item.wastagePercent ?? 0,
          manualCost: material.manualCost,
        },
      ];
    });
  }

  let serviceCount = 0;
  let serviceUpdated = 0;
  let materialModeCount = 0;
  for (const service of services) {
    const existing = await ServiceModel.findOne({
      organizationId,
      name: service.name,
      deletedAt: null,
    });
    const stages = defaultStages(service);
    const recipe = buildRecipe(service.name);
    const pricingMode = recipe.length ? ('material' as const) : service.pricingMode;
    if (recipe.length) materialModeCount += 1;
    if (existing) {
      if (options?.refreshPrices) {
        existing.costPrice = service.costPrice;
        existing.sellPrice = service.sellPrice;
        existing.pricingMode = pricingMode;
        existing.recipe = recipe as never;
        if (!existing.stages?.length) existing.stages = stages as never;
        await existing.save();
        serviceUpdated += 1;
      }
      continue;
    }
    await ServiceModel.create({
      organizationId,
      name: service.name,
      workType: service.workType,
      projectTypes: service.projectTypes,
      unit: service.unit,
      pricingMode,
      description: service.description || undefined,
      costPrice: service.costPrice,
      sellPrice: service.sellPrice,
      recipe,
      stages,
      isDesign: service.isDesign,
      isActive: true,
    });
    serviceCount += 1;
  }

  let vendorCount = 0;
  const offices = await LocationModel.find({
    organizationId,
    deletedAt: null,
    isActive: { $ne: false },
  })
    .select('_id')
    .lean();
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
      locationIds: offices.map((office) => office._id),
      notes: vendor.notes || undefined,
      freightAmount: vendor.freightAmount ?? 0,
      materials: links,
      isActive: true,
    });
    vendorCount += 1;
  }

  let constructionCount = 0;
  let constructionUpdated = 0;
  for (const scope of scopes) {
    const existing = await ServiceModel.findOne({
      organizationId,
      name: scope.name,
      deletedAt: null,
    });
    const stages = defaultStages({ ...scope, workType: 'construction', isDesign: false });
    if (existing) {
      if (options?.refreshPrices) {
        existing.costPrice = scope.costPrice;
        existing.sellPrice = scope.sellPrice;
        if (!existing.stages?.length) existing.stages = stages as never;
        await existing.save();
        constructionUpdated += 1;
      }
      continue;
    }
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
      stages,
      isDesign: false,
      isActive: true,
    });
    constructionCount += 1;
  }

  const templateCount = await MessageTemplateModel.countDocuments({ organizationId });
  let templatesSeeded = false;
  if (templateCount === 0) {
    try {
      await MessageTemplateModel.insertMany(
        DEFAULT_TEMPLATES.map((template) => ({ ...template, organizationId })),
        { ordered: false },
      );
      templatesSeeded = true;
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code !== 11000) throw error;
    }
  } else {
    await MessageTemplateModel.updateOne(
      { organizationId, key: 'payment-reminder' },
      { $set: { enabled: true } },
    );
  }

  return {
    serviceCount,
    serviceUpdated,
    constructionCount,
    constructionUpdated,
    materialCount,
    materialUpdated,
    vendorCount,
    materialModeCount,
    templatesSeeded,
  };
}
