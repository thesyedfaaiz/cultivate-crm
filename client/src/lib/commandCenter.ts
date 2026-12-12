import type { ClientRecord, LatLng } from '../types/client'
import { addressLatLng, clientLocationIds, clientLocationName, formatClientAddress } from '../types/client'
import type { ContractRecord } from '../types/contract'
import type { ProjectRecord, ProjectServiceItem, StageStatus } from '../types/project'
import { projectCostSummary, projectProgress, serviceStatus } from '../types/project'
import type { QuoteRecord } from '../types/quote'
import { formatDate } from './formatDate'
import {
  DISTRIBUTION_TONE,
  distributionLeaves,
  isWorkTypeId,
  formatWorkLabel,
  recordLeaves,
  type WorkFilter,
  type WorkTypeId,
} from './workCatalog'

export type PortfolioHealth = 'on_track' | 'attention' | 'at_risk'

export type PortfolioItem = {
  id: string
  index: number
  name: string
  address: string
  typeLabel: string
  locationName: string
  locationId: string
  health: PortfolioHealth
  progressPercent: number
  hasProgress: boolean
  projectId?: string
  projectNumber?: string
  projectTitle?: string
  startDate?: string
  targetCompletionDate?: string
  services: Array<{
    _id: string
    name: string
    status: StageStatus
    progressPercent: number
    completedAt?: string
    dueDate?: string
  }>
  contractId?: string
  contractNumber?: string
  contractStatus?: string
  quoteCount: number
  /** True when the visible work is a quote and no project has been started. */
  quoteOnly?: boolean
  contractValue: number
  createdAt?: string
  /** Null until the client's address has been pinned or geocoded. */
  coordinates: LatLng | null
}

export const HEALTH_META: Record<
  PortfolioHealth,
  { label: string; tone: 'forest' | 'orange' | 'danger'; badge: 'success' | 'warning' | 'danger' }
> = {
  on_track: { label: 'On Track', tone: 'forest', badge: 'success' },
  attention: { label: 'Attention', tone: 'orange', badge: 'warning' },
  at_risk: { label: 'At Risk', tone: 'danger', badge: 'danger' },
}

function locationName(client: ClientRecord) {
  const name = clientLocationName(client)
  return name === '—' ? 'Unassigned' : name
}

function locationId(client: ClientRecord) {
  return clientLocationIds(client)[0] ?? 'unassigned'
}

function typeLabel(type: ClientRecord['type']) {
  switch (type) {
    case 'residential':
      return 'Residence'
    case 'commercial':
      return 'Commercial'
    case 'hoa':
      return 'HOA'
    case 'estate':
      return 'Estate'
    default:
      return 'Client'
  }
}

function clientIdOf(value: { clientId: string | { _id: string } }) {
  return typeof value.clientId === 'string' ? value.clientId : value.clientId._id
}

function recordId(value: string | { _id: string } | null | undefined) {
  if (!value) return ''
  return typeof value === 'string' ? value : value._id
}

export type WorkCategory = WorkTypeId

export function isWorkCategory(value: string | undefined): value is WorkCategory {
  return isWorkTypeId(value)
}

function quoteWork(quote: QuoteRecord): WorkTypeId | undefined {
  return isWorkTypeId(quote.workType) ? quote.workType : undefined
}

function contractWork(contract: ContractRecord, quotes: Map<string, QuoteRecord>) {
  const linked = quotes.get(recordId(contract.quoteId))
  if (linked) return quoteWork(linked)
  if (typeof contract.quoteId === 'object' && isWorkTypeId(contract.quoteId.workType)) {
    return contract.quoteId.workType
  }
  return undefined
}

function projectWork(project: ProjectRecord, quotes: Map<string, QuoteRecord>) {
  if (isWorkTypeId(project.workType)) return project.workType
  const linked = quotes.get(recordId(project.quoteId))
  if (linked) return quoteWork(linked)
  if (typeof project.quoteId === 'object' && isWorkTypeId(project.quoteId.workType)) {
    return project.quoteId.workType
  }
  return undefined
}

/**
 * Keep quotes, contracts, projects, and the clients that own them for one work
 * type. A project uses its own work type. A contract follows the quote it came from.
 */
export function recordsForWorkCategory(input: {
  clients: ClientRecord[]
  contracts: ContractRecord[]
  quotes: QuoteRecord[]
  projects: ProjectRecord[]
  category: WorkFilter
}) {
  if (input.category === 'all') return input
  const quotesById = new Map(input.quotes.map((quote) => [quote._id, quote]))
  const quotes = input.quotes.filter((quote) => quoteWork(quote) === input.category)
  const contracts = input.contracts.filter(
    (contract) => contractWork(contract, quotesById) === input.category,
  )
  const projects = input.projects.filter(
    (project) => projectWork(project, quotesById) === input.category,
  )
  const clientIds = new Set<string>()
  for (const record of [...quotes, ...contracts, ...projects]) clientIds.add(clientIdOf(record))
  return {
    clients: input.clients.filter((client) => clientIds.has(client._id)),
    contracts,
    quotes,
    projects,
  }
}

/**
 * Counts jobs on the leaves of the work catalog. A job tagged with two
 * subtypes counts in both slices. The job total is the number of quotes and
 * projects, not the sum of the slices. A quote that already became a project
 * is counted on the project only.
 */
export function workDistribution(input: {
  quotes: QuoteRecord[]
  projects: ProjectRecord[]
  workType: WorkFilter
}) {
  const leaves = distributionLeaves(input.workType)
  const counts = new Map(leaves.map((leaf) => [leaf.id, 0]))
  const projectQuoteIds = new Set(
    input.projects.map((project) => recordId(project.quoteId)).filter(Boolean),
  )
  let jobs = 0

  const add = (workType: string | undefined, projectTypes: string[] | undefined) => {
    const keys = recordLeaves(workType, projectTypes).filter((key) => counts.has(key))
    if (!keys.length) return
    jobs += 1
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  for (const project of input.projects) add(project.workType, project.projectTypes)
  for (const quote of input.quotes) {
    if (projectQuoteIds.has(quote._id)) continue
    add(quote.workType, quote.projectTypes)
  }

  return {
    jobs,
    slices: leaves.map((leaf) => ({
      id: leaf.id,
      label: leaf.label,
      value: counts.get(leaf.id) ?? 0,
      tone: DISTRIBUTION_TONE[leaf.id] ?? 'forest',
    })),
  }
}

export function buildPortfolio(input: {
  clients: ClientRecord[]
  contracts: ContractRecord[]
  quotes: QuoteRecord[]
  projects?: ProjectRecord[]
}): PortfolioItem[] {
  const contractsByClient = new Map<string, ContractRecord[]>()
  for (const contract of input.contracts) {
    const clientId = clientIdOf(contract)
    const list = contractsByClient.get(clientId) ?? []
    list.push(contract)
    contractsByClient.set(clientId, list)
  }

  const quotesByClient = new Map<string, QuoteRecord[]>()
  for (const quote of input.quotes) {
    const clientId = clientIdOf(quote)
    const list = quotesByClient.get(clientId) ?? []
    list.push(quote)
    quotesByClient.set(clientId, list)
  }

  const projectsByClient = new Map<string, ProjectRecord[]>()
  for (const project of input.projects ?? []) {
    const clientId = clientIdOf(project)
    const list = projectsByClient.get(clientId) ?? []
    list.push(project)
    projectsByClient.set(clientId, list)
  }

  return input.clients.map((client, index) => {
    const clientContracts = contractsByClient.get(client._id) ?? []
    const clientQuotes = quotesByClient.get(client._id) ?? []
    const clientProjects = projectsByClient.get(client._id) ?? []
    const activeProject =
      clientProjects.find((item) => item.status === 'active') ??
      clientProjects.find((item) => item.status === 'on_hold') ??
      clientProjects[0]
    const activeContract =
      clientContracts.find((item) => item.status === 'active' || item.status === 'signed') ??
      clientContracts.find((item) => item.status === 'draft') ??
      clientContracts[0]

    let health: PortfolioHealth = 'at_risk'
    if (clientContracts.some((item) => item.status === 'active' || item.status === 'signed')) {
      health = 'on_track'
    } else if (
      clientContracts.some((item) => item.status === 'draft') ||
      clientQuotes.some((item) =>
        ['draft', 'pending_approval', 'approved', 'sent', 'accepted'].includes(item.status),
      )
    ) {
      health = 'attention'
    } else if (client.status !== 'active') {
      health = 'attention'
    }

    const services = (activeProject?.services ?? [])
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map(serviceStep)
    const progressPercent = activeProject ? projectProgress(activeProject) : 0
    const openQuote = clientQuotes.find((item) =>
      ['draft', 'pending_approval', 'approved', 'sent', 'accepted'].includes(item.status),
    )
    const workSource = activeProject ?? openQuote ?? clientQuotes[0]
    const workLabel = workSource
      ? formatWorkLabel(workSource.workType, workSource.projectTypes)
      : ''

    return {
      id: client._id,
      index: index + 1,
      name: client.name,
      address: formatClientAddress(client.address) || 'Address not set',
      typeLabel: workLabel && workLabel !== 'Work' ? workLabel : typeLabel(client.type),
      quoteOnly: !activeProject && Boolean(workSource),
      locationName: locationName(client),
      locationId: locationId(client),
      health,
      progressPercent,
      hasProgress: services.length > 0,
      projectId: activeProject?._id,
      projectNumber: activeProject?.projectNumber,
      projectTitle: activeProject?.title,
      startDate: activeProject?.startDate,
      targetCompletionDate: activeProject?.targetCompletionDate,
      services,
      contractId: activeContract?._id,
      contractNumber: activeContract?.contractNumber,
      contractStatus: activeContract?.status,
      quoteCount: clientQuotes.length,
      contractValue: activeContract?.currentValue ?? 0,
      createdAt: client.createdAt,
      coordinates: addressLatLng(client.address),
    }
  })
}

/** Grid for roles that see assigned jobs and not the client list. */
export function portfolioFromProjects(projects: ProjectRecord[]): PortfolioItem[] {
  return projects.map((project, index) => {
    const client = typeof project.clientId === 'object' ? project.clientId : null
    const location = typeof project.locationId === 'object' ? project.locationId : null
    const services = (project.services ?? [])
      .slice()
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map(serviceStep)
    const health: PortfolioHealth =
      project.scheduleStatus === 'delayed' || project.status === 'on_hold'
        ? 'at_risk'
        : project.scheduleStatus === 'at_risk'
          ? 'attention'
          : 'on_track'
    return {
      id: project._id,
      index: index + 1,
      name: project.title,
      address: client ? formatClientAddress(client.address) || 'Address not set' : 'Address not set',
      typeLabel: formatWorkLabel(project.workType, project.projectTypes),
      locationName: location?.name ?? 'Unassigned',
      locationId: location?._id ?? 'unassigned',
      health,
      progressPercent: project.progressPercent ?? 0,
      hasProgress: services.length > 0,
      projectId: project._id,
      projectNumber: project.projectNumber,
      projectTitle: project.title,
      startDate: project.startDate,
      targetCompletionDate: project.targetCompletionDate,
      services,
      quoteCount: 0,
      contractValue: 0,
      createdAt: project.createdAt,
      coordinates: client ? addressLatLng(client.address) : null,
    }
  })
}

export function portfolioStats(items: PortfolioItem[]) {
  const total = items.length
  const onTrack = items.filter((item) => item.health === 'on_track').length
  const attention = items.filter((item) => item.health === 'attention').length
  const atRisk = items.filter((item) => item.health === 'at_risk').length
  const withProgress = items.filter((item) => item.hasProgress)
  const portfolioCompletion =
    withProgress.length > 0
      ? Math.round(
          withProgress.reduce((sum, item) => sum + item.progressPercent, 0) / withProgress.length,
        )
      : 0
  const pct = (count: number) => (total > 0 ? Math.round((count / total) * 100) : 0)

  return {
    total,
    onTrack,
    attention,
    atRisk,
    onTrackPct: pct(onTrack),
    attentionPct: pct(attention),
    atRiskPct: pct(atRisk),
    portfolioCompletion,
    projectsWithStages: withProgress.length,
  }
}

export const OPEN_QUOTE_STATUSES = ['draft', 'pending_approval', 'approved', 'sent']

export type ProfitCostAnalysis = {
  projectCount: number
  /** Sell after discount, before tax. */
  revenue: number
  expectedCost: number
  /** Sum of actual costs that have been recorded. Missing actuals are not treated as zero profit. */
  actualCost: number
  expectedProfit: number
  /**
   * Sell minus actual, only for projects whose every staged service has an actual cost.
   * Null when no open project is fully recorded.
   */
  profitSoFar: number | null
  profitSoFarCount: number
}

function cents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Approved-quote economics for one project. Tax and the contract total are not revenue. */
function quoteEconomics(project: ProjectRecord) {
  const quote = project.quoteId
  if (!quote || typeof quote === 'string') return null
  const summary = projectCostSummary(project)
  const hasCost =
    typeof quote.totalCost === 'number' ||
    (project.services ?? []).some((service) => typeof service.cost === 'number') ||
    typeof project.budget === 'number'
  if (!hasCost) return null
  const expectedCost = typeof quote.totalCost === 'number' ? quote.totalCost : summary.expected
  const margin = typeof quote.totalMargin === 'number' ? quote.totalMargin : undefined
  if (typeof quote.subtotal === 'number') {
    const sell = quote.subtotal - (quote.totalDiscount ?? 0)
    return {
      sell,
      expectedCost,
      profit: margin ?? sell - expectedCost,
      actual: summary.actual,
      allRecorded: summary.allStagedRecorded,
    }
  }
  if (margin !== undefined) {
    return {
      sell: margin + expectedCost,
      expectedCost,
      profit: margin,
      actual: summary.actual,
      allRecorded: summary.allStagedRecorded,
    }
  }
  return null
}

/**
 * Expected vs actual for projects that are still open. Done projects are left
 * out: their profit is final and no longer part of this comparison.
 */
export function profitCostAnalysis(projects: ProjectRecord[]): ProfitCostAnalysis {
  let revenue = 0
  let expectedCost = 0
  let actualCost = 0
  let expectedProfit = 0
  let profitSoFar = 0
  let profitSoFarCount = 0
  let projectCount = 0
  for (const project of projects) {
    if (project.status === 'done') continue
    const row = quoteEconomics(project)
    if (!row) continue
    projectCount += 1
    revenue += row.sell
    expectedCost += row.expectedCost
    actualCost += row.actual
    expectedProfit += row.profit
    if (row.allRecorded) {
      profitSoFar += row.sell - row.actual
      profitSoFarCount += 1
    }
  }
  return {
    projectCount,
    revenue: cents(revenue),
    expectedCost: cents(expectedCost),
    actualCost: cents(actualCost),
    expectedProfit: cents(expectedProfit),
    profitSoFar: profitSoFarCount > 0 ? cents(profitSoFar) : null,
    profitSoFarCount,
  }
}

export function clientsByLocation(items: PortfolioItem[]) {
  const map = new Map<string, { id: string; label: string; value: number }>()
  for (const item of items) {
    const current = map.get(item.locationId)
    if (current) current.value += 1
    else map.set(item.locationId, { id: item.locationId, label: item.locationName, value: 1 })
  }
  return [...map.values()].sort((a, b) => b.value - a.value)
}

function formatShortDate(value?: string) {
  if (!value) return null
  const formatted = formatDate(value)
  return formatted === '—' ? null : formatted
}

export function daysRemaining(targetCompletionDate?: string) {
  if (!targetCompletionDate) return null
  const target = new Date(targetCompletionDate)
  if (Number.isNaN(target.getTime())) return null
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  target.setHours(0, 0, 0, 0)
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

function serviceStep(service: ProjectServiceItem) {
  const status = serviceStatus(service)
  const open = service.stages.find((stage) => stage.status !== 'done')
  const finished = [...service.stages].reverse().find((stage) => stage.status === 'done')
  return {
    _id: service._id,
    name: service.name,
    status,
    progressPercent: service.progressPercent,
    completedAt: status === 'done' ? finished?.completedAt : undefined,
    dueDate: open?.dueDate ?? finished?.dueDate,
  }
}

export function stageStepperSteps(
  services: Array<{
    _id: string
    name: string
    status: StageStatus
    progressPercent: number
    completedAt?: string
    dueDate?: string
  }>,
) {
  return services.map((service) => {
    const doneDate = formatShortDate(service.completedAt || service.dueDate)
    const dueDate = formatShortDate(service.dueDate)
    return {
      id: service._id,
      label: service.name,
      status:
        service.status === 'done'
          ? ('completed' as const)
          : service.status === 'in_progress'
            ? ('current' as const)
            : ('pending' as const),
      detail:
        service.status === 'done'
          ? doneDate
            ? `Completed ${doneDate}`
            : 'Completed'
          : service.status === 'in_progress'
            ? `In Progress ${service.progressPercent || 0}% Complete`
            : dueDate
              ? `Pending ${dueDate}`
              : 'Pending',
    }
  })
}
