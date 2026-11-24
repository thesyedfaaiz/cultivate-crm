import { QuoteModel } from '../modules/quotes/infrastructure/QuoteModel.js';
import { ProjectModel } from '../modules/projects/infrastructure/ProjectModel.js';
import { ServiceModel } from '../modules/catalog/infrastructure/ServiceModel.js';
import {
  fromLegacyProjectType,
  fromLegacyService,
  isLumpSumWork,
  type WorkTypeId,
} from './workCatalog.js';

type LegacyLine = { kind?: string; materials?: unknown; extras?: unknown; serviceId?: unknown };

function migratedLines(lines: LegacyLine[] | undefined, workType: WorkTypeId) {
  return (lines ?? []).map((line) => {
    const next = line.kind === 'stage' ? { ...line, kind: 'simple' } : { ...line }
    if (!isLumpSumWork(workType)) return next
    return {
      ...next,
      kind: next.kind === 'custom' ? 'custom' : 'simple',
      unit: 'LS',
      quantity: 1,
      materials: [],
    }
  })
}

/**
 * Rewrites records saved with the old single project type / service category
 * so the live database matches the work-type catalog. Safe to run on every boot.
 */
export async function migrateWorkTypes() {
  const quotes = await QuoteModel.collection
    .find({ workType: { $exists: false } })
    .project({ projectType: 1, lines: 1 })
    .toArray()
  for (const quote of quotes) {
    const mapped = fromLegacyProjectType(typeof quote.projectType === 'string' ? quote.projectType : undefined)
    await QuoteModel.collection.updateOne(
      { _id: quote._id },
      {
        $set: {
          workType: mapped.workType,
          projectTypes: mapped.projectTypes,
          lines: migratedLines(quote.lines as LegacyLine[] | undefined, mapped.workType),
        },
        $unset: { projectType: '' },
      },
    )
  }

  const projects = await ProjectModel.collection
    .find({ workType: { $exists: false } })
    .project({ projectType: 1 })
    .toArray()
  for (const project of projects) {
    const mapped = fromLegacyProjectType(
      typeof project.projectType === 'string' ? project.projectType : undefined,
    )
    await ProjectModel.collection.updateOne(
      { _id: project._id },
      {
        $set: { workType: mapped.workType, projectTypes: mapped.projectTypes },
        $unset: { projectType: '' },
      },
    )
  }

  const services = await ServiceModel.collection
    .find({ workType: { $exists: false } })
    .project({ category: 1, pricingMode: 1 })
    .toArray()
  for (const service of services) {
    const mapped = fromLegacyService(
      typeof service.category === 'string' ? service.category : undefined,
      typeof service.pricingMode === 'string' ? service.pricingMode : undefined,
    )
    if (!mapped.keep) {
      await ServiceModel.collection.updateOne(
        { _id: service._id },
        {
          $set: {
            workType: 'outdoor',
            projectTypes: ['landscaping'],
            pricingMode: 'simple',
            isActive: false,
            deletedAt: new Date(),
          },
          $unset: { category: '' },
        },
      )
      continue
    }
    await ServiceModel.collection.updateOne(
      { _id: service._id },
      {
        $set: {
          workType: mapped.workType,
          projectTypes: mapped.projectTypes,
          pricingMode: mapped.pricingMode,
        },
        $unset: { category: '' },
      },
    )
  }

  const lumpTypes = ['construction', 'inspection'];
  const lumpServices = await ServiceModel.collection.updateMany(
    {
      workType: { $in: lumpTypes },
      $or: [
        { pricingMode: { $ne: 'simple' } },
        { unit: { $ne: 'LS' } },
        { projectTypes: { $exists: true, $not: { $size: 0 } } },
        { 'recipe.0': { $exists: true } },
      ],
    },
    { $set: { pricingMode: 'simple', unit: 'LS', projectTypes: [], recipe: [] } },
  );

  const moved = quotes.length + projects.length + services.length
  if (moved > 0) {
    console.log(`Migrated ${quotes.length} quotes, ${projects.length} projects, ${services.length} services to work types`)
  }
  if (lumpServices.modifiedCount > 0) {
    console.log(`Set ${lumpServices.modifiedCount} construction and inspection services to a lump sum`)
  }
}
