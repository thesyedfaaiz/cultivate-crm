/**
 * Loads the client workbook seed in src/seed/base and inserts it for one company.
 * Offices are created by the company seed before this runs.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Types } from 'mongoose';
import { PARTNER_TRADE_IDS } from '../modules/catalog/domain/partnerTrades.js';
import { MATERIAL_UNITS, SERVICE_UNITS } from '../modules/catalog/domain/units.js';
import { MaterialModel } from '../modules/catalog/infrastructure/MaterialModel.js';
import { PartnerModel, PARTNER_ROLES } from '../modules/catalog/infrastructure/PartnerModel.js';
import { ServiceModel } from '../modules/catalog/infrastructure/ServiceModel.js';
import { VendorModel } from '../modules/catalog/infrastructure/VendorModel.js';
import { PROJECT_SUBTYPE_IDS, WORK_TYPE_IDS } from '../shared/workCatalog.js';

const dataDir = path.resolve(process.cwd(), 'src/seed/base');

interface LocationSeed {
  name: string;
  code: string;
  timezone: string;
  isActive: boolean;
}

interface MaterialSeed {
  name: string;
  defaultUnit: string;
  manualCost: number;
  isActive: boolean;
  category: string;
}

interface VendorRateSeed {
  materialName: string;
  rate: number;
  unit: string;
}

interface VendorSeed {
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  locationNames: string[];
  categories: string[];
  status: 'active' | 'prospect' | 'inactive';
  freightAmount?: number;
  notes?: string;
  isActive: boolean;
  materials: VendorRateSeed[];
}

interface StageSeed {
  name: string;
  weight: number;
  sortOrder?: number;
}

interface RecipeSeed {
  materialName: string;
  qtyPerUnit: number;
  materialUnit: string;
  wastagePercent: number;
}

interface ServiceSeed {
  name: string;
  category: string;
  workType: string;
  projectTypes: string[];
  unit: string;
  pricingMode: string;
  costPrice: number;
  sellPrice: number;
  isDesign: boolean;
  description?: string;
  stages: StageSeed[];
  recipe: RecipeSeed[];
}

interface PartnerSeed {
  name: string;
  roles: string[];
  trade?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  locationNames: string[];
  specialty: string;
  status: 'active' | 'prospect' | 'inactive';
  notes?: string;
  isActive: boolean;
}

export interface BaseSeed {
  locations: LocationSeed[];
  materials: MaterialSeed[];
  vendors: VendorSeed[];
  services: ServiceSeed[];
  partners: PartnerSeed[];
}

const WORK_TYPES = new Set<string>(WORK_TYPE_IDS);
const PROJECT_TYPES = new Set<string>(PROJECT_SUBTYPE_IDS);
const SERVICE_UNIT_SET = new Set<string>(SERVICE_UNITS);
const MATERIAL_UNIT_SET = new Set<string>(MATERIAL_UNITS);
const PARTNER_ROLE_SET = new Set<string>(PARTNER_ROLES);
const CATALOG_STATUSES = new Set(['active', 'prospect', 'inactive']);
const PARTNER_TRADE_SET = new Set<string>(PARTNER_TRADE_IDS);

async function readJson<T>(fileName: string): Promise<T> {
  const raw = await readFile(path.join(dataDir, fileName), 'utf8');
  return JSON.parse(raw) as T;
}

function uniqueNames(label: string, names: string[]) {
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) throw new Error(`Duplicate ${label} name: ${name}`);
    seen.add(name);
  }
}

export async function loadBaseSeed(): Promise<BaseSeed> {
  const [locations, materials, vendors, services, partners] = await Promise.all([
    readJson<LocationSeed[]>('locations.json'),
    readJson<MaterialSeed[]>('materials.json'),
    readJson<VendorSeed[]>('vendors.json'),
    readJson<ServiceSeed[]>('services.json'),
    readJson<PartnerSeed[]>('partners.json'),
  ]);
  return { locations, materials, vendors, services, partners };
}

/** Check the files before anything is deleted. */
export function assertBaseSeed(data: BaseSeed) {
  if (!data.locations.length) throw new Error('Seed has no offices');
  uniqueNames('office', data.locations.map((item) => item.name));
  uniqueNames('office code', data.locations.map((item) => item.code.toUpperCase()));
  const officeNames = new Set(data.locations.map((item) => item.name));
  if (!officeNames.has('Porter Ranch HQ')) throw new Error('Seed is missing Porter Ranch HQ');

  uniqueNames('material', data.materials.map((item) => item.name));
  const materialNames = new Set<string>();
  for (const material of data.materials) {
    if (!MATERIAL_UNIT_SET.has(material.defaultUnit)) {
      throw new Error(`Material "${material.name}" has unit ${material.defaultUnit}`);
    }
    if (material.manualCost < 0) throw new Error(`Material "${material.name}" has a negative cost`);
    if (!material.category?.trim()) throw new Error(`Material "${material.name}" has no category`);
    materialNames.add(material.name);
  }

    uniqueNames('vendor', data.vendors.map((item) => item.name));
    for (const vendor of data.vendors) {
      if (!vendor.categories?.length) throw new Error(`Vendor "${vendor.name}" has no category`);
      if (!CATALOG_STATUSES.has(vendor.status)) throw new Error(`Vendor "${vendor.name}" has status ${vendor.status}`);
      for (const office of vendor.locationNames) {
      if (!officeNames.has(office)) throw new Error(`Vendor "${vendor.name}" uses unknown office ${office}`);
    }
    for (const rate of vendor.materials) {
      if (!materialNames.has(rate.materialName)) {
        throw new Error(`Vendor "${vendor.name}" prices unknown material ${rate.materialName}`);
      }
      if (!MATERIAL_UNIT_SET.has(rate.unit)) {
        throw new Error(`Vendor "${vendor.name}" rate for ${rate.materialName} has unit ${rate.unit}`);
      }
    }
  }

  uniqueNames('service', data.services.map((item) => item.name));
  for (const service of data.services) {
    if (!WORK_TYPES.has(service.workType)) throw new Error(`Service "${service.name}" has work type ${service.workType}`);
    if (!SERVICE_UNIT_SET.has(service.unit)) throw new Error(`Service "${service.name}" has unit ${service.unit}`);
    if (!service.category?.trim()) throw new Error(`Service "${service.name}" has no category`);
    if (service.pricingMode !== 'simple' && service.pricingMode !== 'material') {
      throw new Error(`Service "${service.name}" has pricing mode ${service.pricingMode}`);
    }
    for (const projectType of service.projectTypes) {
      if (!PROJECT_TYPES.has(projectType)) {
        throw new Error(`Service "${service.name}" has project type ${projectType}`);
      }
    }
    const weight = service.stages.reduce((sum, stage) => sum + stage.weight, 0);
    if (service.stages.length && weight !== 100) {
      throw new Error(`Service "${service.name}" stage weights add to ${weight}`);
    }
    if (service.pricingMode === 'material' && service.recipe.length === 0) {
      throw new Error(`Service "${service.name}" is material-based and has no recipe`);
    }
    if (service.pricingMode === 'simple' && service.recipe.length > 0) {
      throw new Error(`Service "${service.name}" is a simple rate and also has a recipe`);
    }
    for (const line of service.recipe) {
      if (!materialNames.has(line.materialName)) {
        throw new Error(`Service "${service.name}" uses unknown material ${line.materialName}`);
      }
      if (!MATERIAL_UNIT_SET.has(line.materialUnit)) {
        throw new Error(`Service "${service.name}" recipe unit ${line.materialUnit} is not a material unit`);
      }
      if (line.wastagePercent < 0 || line.wastagePercent > 100) {
        throw new Error(`Service "${service.name}" wastage for ${line.materialName} is ${line.wastagePercent}`);
      }
    }
  }

  uniqueNames('partner', data.partners.map((item) => item.name));
  for (const partner of data.partners) {
    if (!partner.roles.length) throw new Error(`Partner "${partner.name}" has no role`);
    for (const role of partner.roles) {
      if (!PARTNER_ROLE_SET.has(role)) throw new Error(`Partner "${partner.name}" has role ${role}`);
    }
    const isSubcontractor = partner.roles.includes('subcontractor');
    if (!partner.specialty?.trim()) throw new Error(`Partner "${partner.name}" has no specialty`);
    if (!CATALOG_STATUSES.has(partner.status)) throw new Error(`Partner "${partner.name}" has status ${partner.status}`);
    if (!partner.locationNames.length) throw new Error(`Partner "${partner.name}" has no offices`);
    if (isSubcontractor && !partner.trade) throw new Error(`Partner "${partner.name}" has no trade`);
    if (partner.trade && !PARTNER_TRADE_SET.has(partner.trade)) {
      throw new Error(`Partner "${partner.name}" has trade ${partner.trade}`);
    }
    for (const office of partner.locationNames) {
      if (!officeNames.has(office)) throw new Error(`Partner "${partner.name}" uses unknown office ${office}`);
    }
  }
}

export async function applyBaseSeed(
  organizationId: Types.ObjectId,
  data: BaseSeed,
  offices: Map<string, Types.ObjectId>,
) {
  const materialDocs = await MaterialModel.insertMany(
    data.materials.map((material) => ({
      organizationId,
      name: material.name,
      category: material.category,
      defaultUnit: material.defaultUnit,
      manualCost: material.manualCost,
      isActive: material.isActive,
    })),
  );
  const materialByName = new Map(
    materialDocs.map((material) => [
      material.name,
      {
        id: material._id,
        manualCost: material.manualCost ?? 0,
        defaultUnit: material.defaultUnit,
      },
    ]),
  );

  const serviceDocs = await ServiceModel.insertMany(
    data.services.map((service) => ({
      organizationId,
      name: service.name,
      category: service.category,
      workType: service.workType,
      projectTypes: service.projectTypes,
      unit: service.unit,
      pricingMode: service.pricingMode,
      description: service.description || undefined,
      costPrice: service.costPrice,
      sellPrice: service.sellPrice,
      isDesign: service.isDesign,
      isActive: true,
      stages: service.stages,
      recipe: service.recipe.map((line) => {
        const material = materialByName.get(line.materialName);
        if (!material) throw new Error(`Material missing while saving ${service.name}: ${line.materialName}`);
        return {
          materialId: material.id,
          materialName: line.materialName,
          qtyPerUnit: line.qtyPerUnit,
          materialUnit: line.materialUnit,
          wastagePercent: line.wastagePercent,
          manualCost: material.manualCost,
        };
      }),
    })),
  );

  const now = new Date();
  const vendorDocs = await VendorModel.insertMany(
    data.vendors.map((vendor) => ({
      organizationId,
      name: vendor.name,
      contactName: vendor.contactName,
      phone: vendor.phone,
      email: vendor.email,
      locationIds: vendor.locationNames.map((name) => {
        const id = offices.get(name);
        if (!id) throw new Error(`Office missing while saving vendor ${vendor.name}: ${name}`);
        return id;
      }),
      categories: vendor.categories,
      status: vendor.status,
      freightAmount: vendor.freightAmount ?? 0,
      notes: vendor.notes,
      isActive: vendor.isActive,
      materials: vendor.locationNames.flatMap((locationName) => {
        const locationId = offices.get(locationName);
        if (!locationId) throw new Error(`Office missing while saving vendor ${vendor.name}: ${locationName}`);
        return vendor.materials.map((rate) => {
          const material = materialByName.get(rate.materialName);
          if (!material) throw new Error(`Material missing while saving vendor ${vendor.name}: ${rate.materialName}`);
          return {
            materialId: material.id,
            locationId,
            rate: rate.rate,
            stock: 0,
            unit: material.defaultUnit,
            rateUpdatedAt: now,
          };
        });
      }),
    })),
  );

  const partnerDocs = await PartnerModel.insertMany(
    data.partners.map((partner) => ({
      organizationId,
      name: partner.name,
      roles: partner.roles,
      trade: partner.roles.includes('subcontractor') ? partner.trade : undefined,
      specialty: partner.specialty,
      contactName: partner.contactName,
      phone: partner.phone,
      email: partner.email,
      locationIds: partner.locationNames.map((name) => {
        const id = offices.get(name);
        if (!id) throw new Error(`Office missing while saving partner ${partner.name}: ${name}`);
        return id;
      }),
      status: partner.status,
      notes: partner.notes,
      services: [],
      isActive: partner.isActive,
    })),
  );

  return {
    materials: materialDocs.length,
    services: serviceDocs.length,
    recipeLines: serviceDocs.reduce((sum, service) => sum + (service.recipe?.length ?? 0), 0),
    vendors: vendorDocs.length,
    vendorRates: vendorDocs.reduce((sum, vendor) => sum + (vendor.materials?.length ?? 0), 0),
    partners: partnerDocs.length,
  };
}
