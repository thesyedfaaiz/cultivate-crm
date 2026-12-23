export type LocationScorecardFinancials = {
  contractValue: number
  received: number
  outstanding: number
  openRevenue: number
  expectedProfit: number
  monthlyRecurringRevenue: number
}

export type LocationScorecardRow = {
  locationId: string
  name: string
  code?: string
  activeProjects: number
  onTrack: number
  attention: number
  atRisk: number
  financials?: LocationScorecardFinancials
}

export type LocationScorecardTotals = {
  activeProjects: number
  onTrack: number
  attention: number
  atRisk: number
  financials?: LocationScorecardFinancials
}

export type LocationScorecardsQuery = {
  locationId?: string
  from?: string
  to?: string
}

export type LocationScorecardsResponse = {
  period?: { from?: string; to?: string }
  locations: LocationScorecardRow[]
  totals: LocationScorecardTotals
}

/** Synthetic row id for the company totals footer. */
export type LocationScorecardTableRow =
  | (LocationScorecardRow & { kind: 'location' })
  | (LocationScorecardTotals & { kind: 'totals'; locationId: '__totals__'; name: string })