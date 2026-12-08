import { z } from 'zod';
import type { LanguageModel } from '../../ai/domain/LanguageModel.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { ServiceModel } from '../../catalog/infrastructure/ServiceModel.js';
import { AppError } from '../../../shared/errors/AppError.js';
import {
  PROJECT_SUBTYPE_IDS,
  serviceFitsWork,
  serviceWorkTypes,
  workSelectionError,
  workTypeDefinition,
  type WorkTypeId,
} from '../../../shared/workCatalog.js';
import { acceptQuoteScope } from '../domain/quoteScope.js';

const CATALOG_LIMIT = 120;
const SERVICE_WORK_TYPES = serviceWorkTypes().map((work) => work.id) as [WorkTypeId, ...WorkTypeId[]];

const suggestQuoteSchema = z.object({
  scope: z.string().trim().min(1).max(2000),
  workType: z.enum(SERVICE_WORK_TYPES),
  projectTypes: z.array(z.enum(PROJECT_SUBTYPE_IDS)).max(8).optional(),
  excludeServiceIds: z.array(z.string()).max(80).optional(),
});

const modelQuoteSchema = z.object({
  matches: z.array(
    z.object({
      serviceId: z.string(),
      quantity: z.number(),
    }),
  ),
  unmatched: z.array(z.string()),
});

const QUOTE_SCOPE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    matches: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          serviceId: { type: 'string' },
          quantity: { type: 'number' },
        },
        required: ['serviceId', 'quantity'],
      },
    },
    unmatched: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['matches', 'unmatched'],
};

const INSTRUCTIONS = [
  'You choose catalog services for a quote from a written scope of work.',
  'Use only serviceId values from the catalog. Do not invent a service.',
  'Add a service only when the scope asks for that work.',
  'quantity is the line quantity in the service unit.',
  'Set quantity only when the scope states a number in that unit. 400 SF on an SF service is quantity 400. 80 LF on an LF service is quantity 80.',
  'When the scope does not state a number in that unit, set quantity to 0.',
  'A service whose unit is LS or JOB always uses quantity 0.',
  'Do not return prices, costs, or materials.',
  'Put each part of the scope that matches no catalog service into unmatched, as a short phrase. unmatched may be empty.',
  'Return at most 12 services.',
].join('\n');

export interface SuggestedQuoteService {
  serviceId: string;
  name: string;
  unit: string;
  pricingMode: 'simple' | 'material';
  quantity: number | null;
}

export class SuggestQuoteServices {
  constructor(
    private readonly permissionResolver: PermissionResolver,
    private readonly languageModel: LanguageModel,
  ) {}

  async suggest(
    actor: TenantContext,
    raw: unknown,
  ): Promise<{ services: SuggestedQuoteService[]; unmatched: string[] }> {
    if (
      !this.permissionResolver.hasPermission(actor, 'quotes.create') &&
      !this.permissionResolver.hasPermission(actor, 'quotes.update')
    ) {
      throw AppError.forbidden('Missing permission: quotes.create');
    }
    if (!this.languageModel.available) {
      throw AppError.unavailable('Add an OpenAI API key to enable quote suggestions.');
    }

    const input = suggestQuoteSchema.parse(raw);
    const projectTypes = [...new Set(input.projectTypes ?? [])];
    const selection = workSelectionError(input.workType, projectTypes);
    if (selection) throw AppError.badRequest(selection);

    const excluded = new Set(input.excludeServiceIds ?? []);
    const records = await ServiceModel.find({
      organizationId: actor.organizationId,
      deletedAt: null,
      isActive: true,
      workType: input.workType,
    })
      .select('name category unit pricingMode description projectTypes workType')
      .sort({ name: 1 })
      .limit(200)
      .lean();

    const fitting = records.filter((service) =>
      serviceFitsWork(service, input.workType, projectTypes),
    );
    if (fitting.length === 0) {
      throw AppError.badRequest('No services are available for this work type.');
    }
    const available = fitting.filter((service) => !excluded.has(String(service._id))).slice(0, CATALOG_LIMIT);
    if (available.length === 0) {
      throw AppError.badRequest('Every service for this work type is already on the quote.');
    }

    const work = workTypeDefinition(input.workType);
    const projectTypeLabels = (work?.projectTypes ?? [])
      .filter((item) => projectTypes.includes(item.id))
      .map((item) => item.label);
    const catalog = available.map((service) => {
      const labels = (work?.projectTypes ?? [])
        .filter((item) => (service.projectTypes ?? []).includes(item.id))
        .map((item) => item.label);
      const description = service.description?.trim();
      return {
        serviceId: String(service._id),
        name: service.name,
        category: service.category || undefined,
        unit: service.unit,
        kind: service.pricingMode === 'material' ? 'material recipe' : 'simple rate',
        projectTypes: labels,
        description: description ? description.slice(0, 240) : undefined,
      };
    });
    const byId = new Map(available.map((service) => [String(service._id), service]));

    const completion = await this.languageModel.completeStructured({
      task: 'quotes.scope_services',
      instructions: INSTRUCTIONS,
      schemaName: 'quote_scope_services',
      jsonSchema: QUOTE_SCOPE_JSON_SCHEMA,
      organizationId: actor.organizationId,
      actorUserId: actor.userId,
      input: {
        scope: input.scope,
        workType: input.workType,
        workTypeLabel: work?.label,
        projectTypes: projectTypeLabels,
        catalog,
      },
      parse: (value) => {
        const parsed = modelQuoteSchema.safeParse(value);
        if (!parsed.success) throw new Error('Quote services did not match the schema');
        return acceptQuoteScope({
          matches: parsed.data.matches,
          unmatched: parsed.data.unmatched,
          catalog: catalog.map((item) => ({ serviceId: item.serviceId, unit: item.unit })),
          excludeServiceIds: [...excluded],
        });
      },
    });

    const services: SuggestedQuoteService[] = [];
    for (const row of completion.output.services) {
      const service = byId.get(row.serviceId);
      if (!service) continue;
      const pricingMode = service.pricingMode === 'material' ? 'material' : 'simple';
      services.push({
        serviceId: row.serviceId,
        name: service.name,
        unit: service.unit,
        pricingMode,
        quantity: row.quantity,
      });
    }

    return { services, unmatched: completion.output.unmatched };
  }
}
