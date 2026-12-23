import { clientLocationIds, type ClientRecord } from '../types/client'
import type { ContractRecord } from '../types/contract'
import type { ProjectRecord } from '../types/project'
import type { QuoteRecord } from '../types/quote'

export function recordLocationId(locationId: string | { _id: string } | undefined | null) {
  if (!locationId) return ''
  return typeof locationId === 'string' ? locationId : locationId._id
}

function clientIdOf(value: { clientId: string | { _id: string } }) {
  return typeof value.clientId === 'string' ? value.clientId : value.clientId._id
}

/** Narrow Command Center portfolio inputs to one branch (quotes/contracts/projects locationId). */
export function filterRecordsByLocation(input: {
  clients: ClientRecord[]
  contracts: ContractRecord[]
  quotes: QuoteRecord[]
  projects: ProjectRecord[]
  locationId: string
}) {
  const { locationId } = input
  if (!locationId) {
    return {
      clients: input.clients,
      contracts: input.contracts,
      quotes: input.quotes,
      projects: input.projects,
    }
  }

  const quotes = input.quotes.filter((row) => recordLocationId(row.locationId) === locationId)
  const contracts = input.contracts.filter((row) => recordLocationId(row.locationId) === locationId)
  const projects = input.projects.filter((row) => recordLocationId(row.locationId) === locationId)

  const linkedClientIds = new Set([
    ...quotes.map(clientIdOf),
    ...contracts.map(clientIdOf),
    ...projects.map(clientIdOf),
  ])
  for (const client of input.clients) {
    if (clientLocationIds(client).includes(locationId)) linkedClientIds.add(client._id)
  }

  const clients = input.clients.filter((client) => linkedClientIds.has(client._id))

  return { clients, contracts, quotes, projects }
}