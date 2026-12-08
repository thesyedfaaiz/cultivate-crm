import { Types } from 'mongoose';
import { z } from 'zod';
import type { LanguageModel } from '../../ai/domain/LanguageModel.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { AppError } from '../../../shared/errors/AppError.js';
import {
  PROJECT_SUBTYPE_IDS,
  isLumpSumWork,
  servicePriceError,
  serviceWorkTypes,
  workTypeDefinition,
  type WorkTypeId,
} from '../../../shared/workCatalog.js';
import { SERVICE_UNITS } from '../domain/units.js';
import { acceptRecipeQuantities, type RecipeQuantitySuggestion } from '../domain/recipeSuggestion.js';
import { MaterialModel } from '../infrastructure/MaterialModel.js';
import { ServiceModel } from '../infrastructure/ServiceModel.js';

const EXAMPLE_LIMIT = 6;
const EXAMPLE_LINE_LIMIT = 12;

const SERVICE_WORK_TYPES = serviceWorkTypes().map((work) => work.id) as [WorkTypeId, ...WorkTypeId[]];

const suggestRecipeSchema = z.object({
  serviceId: z.string().optional(),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  workType: z.enum(SERVICE_WORK_TYPES),
  projectTypes: z.array(z.enum(PROJECT_SUBTYPE_IDS)).max(8).optional(),
  unit: z.enum(SERVICE_UNITS),
  description: z.string().trim().max(2000).optional(),
  materialIds: z.array(z.string().min(1)).min(1).max(40),
});

const modelRecipeSchema = z.object({
  quantities: z.array(
    z.object({
      materialId: z.string(),
      qtyPerUnit: z.number(),
      wastagePercent: z.number(),
    }),
  ),
});

const RECIPE_QUANTITIES_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    quantities: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          materialId: { type: 'string' },
          qtyPerUnit: { type: 'number' },
          wastagePercent: { type: 'number' },
        },
        required: ['materialId', 'qtyPerUnit', 'wastagePercent'],
      },
    },
  },
  required: ['quantities'],
};

const INSTRUCTIONS = [
  'You estimate how much of each selected material a service uses.',
  'qtyPerUnit is the amount of that material consumed by one unit of the service, before wastage.',
  'If the service unit is SF, the quantity is per square foot. LF is per linear foot. EA, CY, and HR follow the same rule: one of that unit. LS and JOB are one whole service.',
  "Use each material's own unit. Do not convert units.",
  'wastagePercent is the extra percent of that material to order. It is a number from 0 to 100.',
  'Do not fold wastage into qtyPerUnit.',
  'Pieces sold by each, such as plants, stakes, and fittings, usually use wastage 0.',
  'Materials that are cut, spread, or installed, such as pavers, sand, base, and fabric, usually follow the example wastage.',
  "Do not add materials. Return one quantity and one wastage percent for every selected material, using that material's id.",
  'When an example uses the same material on a similar service, follow that quantity and wastage unless this service clearly needs a different amount.',
  'Quantities are zero or positive numbers.',
].join('\n');

interface ExampleLine {
  materialName: string;
  qtyPerUnit: number;
  materialUnit: string;
  wastagePercent: number;
}

export class SuggestServiceRecipe {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly languageModel: LanguageModel,
  ) {}

  async suggest(actor: TenantContext, raw: unknown): Promise<{ quantities: RecipeQuantitySuggestion[] }> {
    this.permissionResolver.requirePermission(actor, 'catalog.manage');
    if (!this.languageModel.available) {
      throw AppError.unavailable('Add an OpenAI API key to enable recipe suggestions.');
    }

    const input = suggestRecipeSchema.parse(raw);
    if (isLumpSumWork(input.workType)) {
      throw AppError.badRequest(
        servicePriceError(input.workType, 'material', input.unit) ??
          'This work does not use a material recipe.',
      );
    }

    const work = workTypeDefinition(input.workType);
    const projectTypes = [...new Set(input.projectTypes ?? [])];
    const allowed = new Set(work?.projectTypes.map((item) => item.id) ?? []);
    if (projectTypes.some((id) => !allowed.has(id))) {
      throw AppError.badRequest('One of the project types does not belong to this work type');
    }
    if (new Set(input.materialIds).size !== input.materialIds.length) {
      throw AppError.badRequest('Each material can only be selected once.');
    }
    if (input.materialIds.some((id) => !Types.ObjectId.isValid(id))) {
      throw AppError.badRequest('One of the selected materials is not in the catalog.');
    }

    const materials = await MaterialModel.find({
      organizationId: actor.organizationId,
      _id: { $in: input.materialIds },
      deletedAt: null,
    })
      .select('name category defaultUnit')
      .lean();
    const byId = new Map(materials.map((item) => [String(item._id), item]));
    if (byId.size !== input.materialIds.length) {
      throw AppError.badRequest('One of the selected materials is not in the catalog.');
    }

    const selectedMaterials = input.materialIds.map((materialId) => {
      const material = byId.get(materialId);
      if (!material) throw AppError.badRequest('One of the selected materials is not in the catalog.');
      return {
        materialId,
        name: material.name,
        category: material.category || undefined,
        unit: material.defaultUnit,
      };
    });

    const examples = await this.loadExamples(actor.organizationId, input);
    const projectTypeLabels = (work?.projectTypes ?? [])
      .filter((item) => projectTypes.includes(item.id))
      .map((item) => item.label);

    const completion = await this.languageModel.completeStructured({
      task: 'catalog.recipe_quantities',
      instructions: INSTRUCTIONS,
      schemaName: 'recipe_quantities',
      jsonSchema: RECIPE_QUANTITIES_JSON_SCHEMA,
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      input: {
        service: {
          name: input.name,
          category: input.category,
          workType: input.workType,
          workTypeLabel: work?.label,
          projectTypes: projectTypeLabels,
          unit: input.unit,
          description: input.description || undefined,
        },
        selectedMaterials,
        examples,
      },
      parse: (value) => {
        const parsed = modelRecipeSchema.safeParse(value);
        if (!parsed.success) throw new Error('Recipe quantities did not match the schema');
        const accepted = acceptRecipeQuantities(input.materialIds, parsed.data.quantities);
        if (!accepted.ok) throw new Error(accepted.reason);
        return accepted.quantities;
      },
    });

    return { quantities: completion.output };
  }

  private async loadExamples(
    organizationId: string,
    input: z.infer<typeof suggestRecipeSchema>,
  ) {
    const excluded: string[] = [];
    if (input.serviceId && Types.ObjectId.isValid(input.serviceId)) excluded.push(input.serviceId);

    const base = {
      organizationId,
      deletedAt: null,
      isActive: true,
      pricingMode: 'material' as const,
      workType: input.workType,
      'recipe.0': { $exists: true },
    };

    const sameCategory = await ServiceModel.find({
      ...base,
      category: input.category,
      _id: { $nin: excluded },
    })
      .select('name unit category recipe')
      .sort({ updatedAt: -1 })
      .limit(EXAMPLE_LIMIT)
      .lean();

    const chosen = [...sameCategory];
    const restLimit = EXAMPLE_LIMIT - chosen.length;
    if (restLimit > 0) {
      const rest = await ServiceModel.find({
        ...base,
        _id: { $nin: [...excluded, ...chosen.map((service) => service._id)] },
      })
        .select('name unit category recipe')
        .sort({ updatedAt: -1 })
        .limit(restLimit)
        .lean();
      chosen.push(...rest);
    }

    return chosen.map((service) => {
      const lines: ExampleLine[] = [];
      for (const item of service.recipe ?? []) {
        if (lines.length >= EXAMPLE_LINE_LIMIT) break;
        const materialName = item.materialName?.trim();
        if (!materialName || typeof item.qtyPerUnit !== 'number') continue;
        lines.push({
          materialName,
          qtyPerUnit: item.qtyPerUnit,
          materialUnit: item.materialUnit || 'EA',
          wastagePercent: typeof item.wastagePercent === 'number' ? item.wastagePercent : 0,
        });
      }
      return {
        name: service.name,
        unit: service.unit,
        category: service.category || undefined,
        lines,
      };
    });
  }
}
