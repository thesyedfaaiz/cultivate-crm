/**
 * One catalog for work. Every work type is a service with stages. Outdoor
 * Living Services is a unit rate or a material recipe and has project
 * subtypes. Construction/Housing and Inspection are one lump sum and have
 * no subtypes. An outdoor service whose unit is LS or JOB is also one price:
 * its quantity stays at 1.
 *
 * The client keeps the same ids in `client/src/lib/workCatalog.ts`.
 */

export const WORK_TYPE_IDS = ['outdoor', 'construction', 'inspection'] as const
export type WorkTypeId = (typeof WORK_TYPE_IDS)[number]

export const PROJECT_SUBTYPE_IDS = ['landscaping', 'hardscaping', 'pool_spa', 'maintenance'] as const
export type ProjectSubtypeId = (typeof PROJECT_SUBTYPE_IDS)[number]

export interface WorkTypeDefinition {
  id: WorkTypeId
  label: string
  /** Rate services can be a unit price or a material recipe. Lump services are one price. */
  price: 'rate' | 'lump'
  projectTypes: Array<{ id: ProjectSubtypeId; label: string }>
}

export const WORK_CATALOG: WorkTypeDefinition[] = [
  {
    id: 'outdoor',
    label: 'Outdoor Living Services',
    price: 'rate',
    projectTypes: [
      { id: 'landscaping', label: 'Landscaping' },
      { id: 'hardscaping', label: 'Hardscaping' },
      { id: 'pool_spa', label: 'Pool & Spa' },
      { id: 'maintenance', label: 'Maintenance' },
    ],
  },
  {
    id: 'construction',
    label: 'Construction/Housing',
    price: 'lump',
    projectTypes: [],
  },
  {
    id: 'inspection',
    label: 'Inspection',
    price: 'lump',
    projectTypes: [],
  },
]

const WORK_BY_ID = new Map(WORK_CATALOG.map((work) => [work.id, work]))

export function isWorkTypeId(value: string | undefined | null): value is WorkTypeId {
  return Boolean(value && WORK_BY_ID.has(value as WorkTypeId))
}

export function workTypeDefinition(id: string | undefined | null) {
  if (!id) return undefined
  return WORK_BY_ID.get(id as WorkTypeId)
}

export function serviceWorkTypes() {
  return WORK_CATALOG
}

export function isLumpSumWork(workType: string | undefined | null) {
  return workTypeDefinition(workType)?.price === 'lump'
}

/** LS and JOB are one charge for the line. Every other unit is a rate per quantity. */
export function isLumpUnit(unit: string | undefined | null) {
  const value = unit?.trim().toUpperCase()
  return value === 'LS' || value === 'JOB'
}

/** Units a quote line can use. Construction and inspection stay LS and do not offer this list. */
export const QUOTE_LINE_UNITS = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB'] as const

/**
 * Outdoor custom lines, and catalog lines that are only a price, can use any quote unit.
 * A catalog line that still has a recipe keeps that service's unit. LS and JOB are the
 * only other choices, because the recipe is written for one of the service's own unit.
 * Lump-sum work types have no unit choice.
 */
export function quoteLineUnitChoices(input: {
  workType: string | undefined
  kind: string | undefined
  serviceUnit?: string | null
}): string[] | null {
  if (isLumpSumWork(input.workType)) return null
  if (input.kind !== 'material') return [...QUOTE_LINE_UNITS]
  const own = input.serviceUnit?.trim().toUpperCase() ?? ''
  if (!own) return ['LS', 'JOB']
  const choices = [own]
  if (own !== 'LS') choices.push('LS')
  if (own !== 'JOB') choices.push('JOB')
  return choices
}

/** Null when the line unit matches the work type and, outdoors, the service or custom rules. */
export function quoteLineUnitError(
  workType: string | undefined,
  line: { kind?: string; unit?: string; quantity?: number },
  serviceUnit?: string | null,
) {
  const lumpWork = quoteLinePriceError(workType, line)
  if (lumpWork) return lumpWork
  if (isLumpSumWork(workType)) return null
  const choices = quoteLineUnitChoices({ workType, kind: line.kind, serviceUnit })
  if (!choices) return null
  const unit = line.unit?.trim().toUpperCase() ?? ''
  if (!choices.includes(unit)) {
    return line.kind === 'material'
      ? 'This service keeps its own unit. LS and JOB are the only other choices.'
      : 'Choose SF, LF, EA, CY, HR, LS, or JOB for this line.'
  }
  const own = serviceUnit?.trim().toUpperCase() ?? ''
  if (line.kind === 'material' && isLumpUnit(unit) && unit !== own) {
    return 'A lump sum line does not keep a material recipe.'
  }
  return null
}

export function allowedLineKinds(workType: WorkTypeId): string[] {
  if (!WORK_BY_ID.has(workType)) return []
  return isLumpSumWork(workType) ? ['simple', 'custom'] : ['simple', 'material', 'custom']
}

/** Null when the selection matches the catalog. */
export function workSelectionError(workType: string | undefined, projectTypes: string[] | undefined) {
  const work = workTypeDefinition(workType)
  if (!work) return 'Choose a work type'
  const unique = [...new Set(projectTypes ?? [])]
  const allowed = new Set(work.projectTypes.map((item) => item.id))
  if (work.projectTypes.length === 0) {
    return unique.length ? `${work.label} does not have project types` : null
  }
  if (unique.length === 0) return `Choose at least one project type for ${work.label}`
  if (unique.some((id) => !allowed.has(id as ProjectSubtypeId))) {
    return 'One of the project types does not belong to this work type'
  }
  return null
}

export function lineKindError(workType: WorkTypeId, kind: string) {
  if (allowedLineKinds(workType).includes(kind)) return null
  const work = WORK_BY_ID.get(workType)
  if (work?.price === 'lump' && kind === 'material') {
    return `${work.label} is a lump sum. It does not use a material recipe.`
  }
  return `${work?.label ?? 'This work type'} quotes use service lines`
}

/** Null when a catalog service matches its work type's price. */
export function servicePriceError(
  workType: string | undefined,
  pricingMode: string | undefined,
  unit: string | undefined,
) {
  if (!isLumpSumWork(workType)) return null
  const label = workTypeDefinition(workType)?.label ?? 'This work'
  if (pricingMode === 'material') return `${label} is a lump sum. It does not use a material recipe.`
  if (unit !== 'LS') return `${label} is one lump sum. The unit is LS.`
  return null
}

/** Null when a quote line matches a lump-sum work type. */
export function quoteLinePriceError(
  workType: string | undefined,
  line: { kind?: string; unit?: string; quantity?: number },
) {
  if (!isLumpSumWork(workType)) return null
  const label = workTypeDefinition(workType)?.label ?? 'This work'
  if (line.kind === 'material') return `${label} is a lump sum. It does not use a material recipe.`
  if (line.unit !== 'LS') return `${label} is one lump sum. The unit is LS.`
  if (line.quantity !== 1) return `${label} is one lump sum. The quantity is 1.`
  return null
}

export function serviceFitsWork(
  service: { workType?: string; projectTypes?: string[] },
  workType: WorkTypeId,
  projectTypes: string[],
) {
  if (service.workType !== workType) return false
  if (!projectTypes.length || !service.projectTypes?.length) return true
  return service.projectTypes.some((id) => projectTypes.includes(id))
}

export function formatWorkLabel(workType: string | undefined, projectTypes: string[] | undefined) {
  const work = workTypeDefinition(workType)
  if (!work) return 'Work'
  if (!work.projectTypes.length) return work.label
  const labels = work.projectTypes
    .filter((item) => (projectTypes ?? []).includes(item.id))
    .map((item) => item.label)
  if (!labels.length) return work.label
  return `${work.label} · ${labels.join(', ')}`
}

/** Maps the old single project-type enum onto the catalog. */
export function fromLegacyProjectType(value: string | undefined | null): {
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
} {
  switch (value) {
    case 'hardscape':
      return { workType: 'outdoor', projectTypes: ['hardscaping'] }
    case 'maintenance':
      return { workType: 'outdoor', projectTypes: ['maintenance'] }
    case 'pool':
    case 'pool_spa':
      return { workType: 'outdoor', projectTypes: ['pool_spa'] }
    case 'construction':
      return { workType: 'construction', projectTypes: [] }
    case 'inspection':
      return { workType: 'inspection', projectTypes: [] }
    case 'landscape':
    case 'other':
    default:
      return { workType: 'outdoor', projectTypes: ['landscaping'] }
  }
}

/**
 * Old service categories become a work type. Construction and inspection stay
 * services and are stored as a lump sum.
 */
export function fromLegacyService(category: string | undefined, pricingMode: string | undefined) {
  if (category === 'construction' || category === 'inspection') {
    return {
      keep: true as const,
      workType: category,
      projectTypes: [] as ProjectSubtypeId[],
      pricingMode: 'simple' as const,
    }
  }
  const projectTypes: ProjectSubtypeId[] =
    category === 'hardscape'
      ? ['hardscaping']
      : category === 'pool'
        ? ['pool_spa']
        : category === 'maintenance'
          ? ['maintenance']
          : ['landscaping']
  return {
    keep: true as const,
    workType: 'outdoor' as const,
    projectTypes,
    pricingMode: pricingMode === 'material' ? ('material' as const) : ('simple' as const),
  }
}
