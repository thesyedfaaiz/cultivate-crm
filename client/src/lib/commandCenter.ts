import type { ClientRecord } from '../types/client'
import { formatClientAddress } from '../types/client'
import type { ContractRecord } from '../types/contract'
import type { ProjectRecord, ProjectStage } from '../types/project'
import { stageProgress } from '../types/project'
import type { QuoteRecord } from '../types/quote'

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
  stages: ProjectStage[]
  contractId?: string
  contractNumber?: string
  contractStatus?: string
  quoteCount: number
  contractValue: number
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
  if (typeof client.locationId === 'string') return 'Unassigned'
  return client.locationId?.name ?? 'Unassigned'
}

function locationId(client: ClientRecord) {
  if (typeof client.locationId === 'string') return client.locationId
  return client.locationId?._id ?? 'unassigned'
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

    const stages = activeProject?.stages ?? []
    const progressPercent = activeProject ? stageProgress(activeProject) : 0

    return {
      id: client._id,
      index: index + 1,
      name: client.name,
      address: formatClientAddress(client.address) || 'Address not set',
      typeLabel: typeLabel(client.type),
      locationName: locationName(client),
      locationId: locationId(client),
      health,
      progressPercent,
      hasProgress: stages.length > 0,
      projectId: activeProject?._id,
      projectNumber: activeProject?.projectNumber,
      projectTitle: activeProject?.title,
      startDate: activeProject?.startDate,
      targetCompletionDate: activeProject?.targetCompletionDate,
      stages: [...stages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      contractId: activeContract?._id,
      contractNumber: activeContract?.contractNumber,
      contractStatus: activeContract?.status,
      quoteCount: clientQuotes.length,
      contractValue: activeContract?.currentValue ?? 0,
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

/** Average progress by stage name across live projects (real stages only). */
export function aggregateStageProgress(projects: ProjectRecord[]) {
  const buckets = new Map<
    string,
    { id: string; label: string; total: number; count: number }
  >()

  for (const project of projects) {
    if (project.status === 'done') continue
    for (const stage of project.stages ?? []) {
      const key = stage.name.trim().toLowerCase()
      if (!key) continue
      const current = buckets.get(key)
      if (current) {
        current.total += stage.progressPercent || 0
        current.count += 1
      } else {
        buckets.set(key, {
          id: key,
          label: stage.name.trim(),
          total: stage.progressPercent || 0,
          count: 1,
        })
      }
    }
  }

  return [...buckets.values()]
    .map((item) => ({
      id: item.id,
      label: item.label,
      value: Math.round(item.total / item.count),
    }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, 6)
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
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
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

export function stageStepperSteps(stages: ProjectStage[]) {
  return stages.map((stage) => {
    const doneDate = formatShortDate(stage.completedAt || stage.dueDate)
    const dueDate = formatShortDate(stage.dueDate)
    return {
      id: stage._id,
      label: stage.name,
      status:
        stage.status === 'done'
          ? ('completed' as const)
          : stage.status === 'in_progress'
            ? ('current' as const)
            : ('pending' as const),
      detail:
        stage.status === 'done'
          ? doneDate
            ? `Completed ${doneDate}`
            : 'Completed'
          : stage.status === 'in_progress'
            ? `In Progress ${stage.progressPercent || 0}% Complete`
            : dueDate
              ? `Pending ${dueDate}`
              : 'Pending',
    }
  })
}
