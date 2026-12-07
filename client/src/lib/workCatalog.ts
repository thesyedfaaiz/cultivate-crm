/**
 * Same catalog as `server/src/shared/workCatalog.ts`. Keep the ids in step.
 * Every work type is a service with stages. Outdoor Living Services is a unit
 * rate or a material recipe and has project subtypes. Construction/Housing
 * and Inspection are one lump sum and have no subtypes. An outdoor service
 * whose unit is LS or JOB is also one price: its quantity stays at 1.
 */

export const WORK_TYPE_IDS = ['outdoor', 'construction', 'inspection'] as const
export type WorkTypeId = (typeof WORK_TYPE_IDS)[number]

export const PROJECT_SUBTYPE_IDS = ['landscaping', 'hardscaping', 'pool_spa', 'maintenance'] as const
export type ProjectSubtypeId = (typeof PROJECT_SUBTYPE_IDS)[number]

export type WorkFilter = WorkTypeId | 'all'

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

export const DISTRIBUTION_TONE: Record<string, 'forest' | 'gold' | 'blue' | 'success' | 'orange' | 'danger'> = {
  landscaping: 'forest',
  hardscaping: 'gold',
  pool_spa: 'blue',
  maintenance: 'success',
  construction: 'orange',
  inspection: 'danger',
}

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

export function allowedLineKinds(workType: WorkTypeId) {
  if (!WORK_BY_ID.has(workType)) return [] as string[]
  return isLumpSumWork(workType) ? ['simple', 'custom'] : ['simple', 'material', 'custom']
}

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

export interface DistributionLeaf {
  id: string
  label: string
  workType: WorkTypeId
}

/** Subtypes when a work type has them, otherwise the work type itself. */
export function distributionLeaves(filter: WorkFilter): DistributionLeaf[] {
  const works = filter === 'all' ? WORK_CATALOG : WORK_CATALOG.filter((work) => work.id === filter)
  const leaves: DistributionLeaf[] = []
  for (const work of works) {
    if (work.projectTypes.length === 0) {
      leaves.push({ id: work.id, label: work.label, workType: work.id })
    } else {
      for (const subtype of work.projectTypes) {
        leaves.push({ id: subtype.id, label: subtype.label, workType: work.id })
      }
    }
  }
  return leaves
}

export function recordLeaves(workType: string | undefined, projectTypes: string[] | undefined) {
  const work = workTypeDefinition(workType)
  if (!work) return []
  if (work.projectTypes.length === 0) return [work.id]
  const allowed = new Set(work.projectTypes.map((item) => item.id))
  return (projectTypes ?? []).filter((id) => allowed.has(id as ProjectSubtypeId))
}
