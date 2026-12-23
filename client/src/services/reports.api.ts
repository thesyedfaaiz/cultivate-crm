import type { LocationScorecardsQuery, LocationScorecardsResponse } from '../types/reports'
import { get, query } from './http'
import type { ReportsService } from './reports.types'

export const reportsApi: ReportsService = {
  locationScorecards(params = {}) {
    return get<LocationScorecardsResponse>(`/reports/location-scorecards${query(params)}`)
  },
}