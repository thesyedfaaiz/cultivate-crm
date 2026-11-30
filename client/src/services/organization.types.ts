import type { LocationRecord, OrganizationDetails } from '../types/auth'

export type OrganizationPayload = Record<string, unknown>
export type LocationPayload = Record<string, unknown>

export interface GeocodeAddress {
  line1?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
}

export interface GeocodeHit {
  lat: number
  lng: number
  label: string
  name: string
  placeId: string
  source: string
  address?: GeocodeAddress
}

/** Separate address fields. The lookup tries the street, then the city alone. */
export interface AddressQuery {
  street?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
}

export interface OrganizationService {
  get(): Promise<OrganizationDetails>
  update(payload: OrganizationPayload): Promise<OrganizationDetails>
  uploadLogo(file: File): Promise<OrganizationDetails>
  removeLogo(): Promise<OrganizationDetails>
  listLocations(): Promise<LocationRecord[]>
  createLocation(payload: LocationPayload): Promise<LocationRecord>
  updateLocation(locationId: string, payload: LocationPayload): Promise<LocationRecord>
  deleteLocation(locationId: string): Promise<{ deleted: boolean }>
  /** Suggestions while an address is being typed. */
  suggest(query: string, signal?: AbortSignal): Promise<GeocodeHit[]>
  /** Coordinates for the street, city, and state fields above the map. */
  locate(address: AddressQuery): Promise<GeocodeHit | null>
}
