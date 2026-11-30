import type { LocationRecord, OrganizationDetails } from '../types/auth'
import { api } from '../lib/api'
import { get, patch, post, del, query } from './http'
import type {
  AddressQuery,
  GeocodeHit,
  LocationPayload,
  OrganizationPayload,
  OrganizationService,
} from './organization.types'

export const organizationApi: OrganizationService = {
  get() {
    return get<OrganizationDetails>('/organization')
  },
  update(payload: OrganizationPayload) {
    return patch<OrganizationDetails>('/organization', payload)
  },
  async uploadLogo(file: File) {
    const response = await api.post<{ success: boolean; data: OrganizationDetails }>(
      '/organization/logo',
      file,
      { headers: { 'Content-Type': file.type || 'application/octet-stream' } },
    )
    return response.data.data
  },
  removeLogo() {
    return del<OrganizationDetails>('/organization/logo')
  },
  listLocations() {
    return get<LocationRecord[]>('/organization/locations')
  },
  createLocation(payload: LocationPayload) {
    return post<LocationRecord>('/organization/locations', payload)
  },
  updateLocation(locationId: string, payload: LocationPayload) {
    return patch<LocationRecord>(`/organization/locations/${locationId}`, payload)
  },
  deleteLocation(locationId: string) {
    return del<{ deleted: boolean }>(`/organization/locations/${locationId}`)
  },
  suggest(search: string, signal?: AbortSignal) {
    return get<GeocodeHit[]>(`/organization/geocode/suggest${query({ q: search })}`, { signal })
  },
  locate(address: AddressQuery) {
    return get<GeocodeHit | null>(
      `/organization/geocode${query({
        street: address.street,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country,
      })}`,
    )
  },
}
