import type { LocationScorecardsQuery, LocationScorecardsResponse } from '../types/reports'

export interface ReportsService {
  locationScorecards: (params?: LocationScorecardsQuery) => Promise<LocationScorecardsResponse>
}