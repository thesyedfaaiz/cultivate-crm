import { formatPhone, storedPhone } from '../lib/phone'

export type ClientType = 'residential' | 'commercial' | 'hoa' | 'estate'
export type ClientSource = 'referral' | 'web' | 'ad' | 'walk_in' | 'partner' | 'other'
export type ClientStatus = 'active' | 'inactive' | 'prospect'

/** GeoJSON Point — coordinates are [longitude, latitude], not the reverse. */
export interface GeoPoint {
  type: 'Point'
  coordinates: [number, number] | number[]
}

export interface ClientAddress {
  line1?: string
  line2?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
  geo?: GeoPoint
  geocodedAt?: string
  geocodeSource?: 'manual' | 'nominatim' | 'mapbox'
  geocodeLabel?: string
}

export interface LatLng {
  lat: number
  lng: number
}

export function addressLatLng(address?: ClientAddress): LatLng | null {
  const coords = address?.geo?.coordinates
  if (!coords || coords.length < 2) return null
  const [lng, lat] = coords
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return { lat: lat as number, lng: lng as number }
}

export interface ClientLocationRef {
  _id: string
  name: string
  code?: string
  address?: ClientAddress
}

export interface ClientRecord {
  _id: string
  organizationId: string
  locationId: ClientLocationRef | string
  locationIds?: Array<ClientLocationRef | string>
  name: string
  type: ClientType
  source: ClientSource
  status: ClientStatus
  email?: string
  phone?: string
  secondaryPhone?: string
  address?: ClientAddress
  billingAddress?: ClientAddress
  notes?: string
  /** ISO date YYYY-MM-DD */
  birthday?: string
  tags?: string[]
  createdAt?: string
  updatedAt?: string
}

export interface ClientSummary {
  total: number
  byType: Record<string, number>
  byStatus: Record<string, number>
}

export interface ClientFormValues {
  name: string
  locationIds: string[]
  type: ClientType
  source: ClientSource
  status: ClientStatus
  email: string
  phone: string
  secondaryPhone: string
  addressLine1: string
  addressLine2: string
  city: string
  state: string
  postalCode: string
  notes: string
  birthday: string
  /** Set by the map picker; null means "let the server geocode the text". */
  lat: number | null
  lng: number | null
}

export const CLIENT_TYPE_OPTIONS: Array<{ value: ClientType; label: string }> = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'hoa', label: 'HOA' },
  { value: 'estate', label: 'Estate' },
]

export const CLIENT_SOURCE_OPTIONS: Array<{ value: ClientSource; label: string }> = [
  { value: 'referral', label: 'Referral' },
  { value: 'web', label: 'Web' },
  { value: 'ad', label: 'Ad' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'partner', label: 'Partner' },
  { value: 'other', label: 'Other' },
]

export const CLIENT_STATUS_OPTIONS: Array<{ value: ClientStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'prospect', label: 'Prospect' },
  { value: 'inactive', label: 'Inactive' },
]

export function emptyClientForm(locationId = ''): ClientFormValues {
  return {
    name: '',
    locationIds: locationId ? [locationId] : [],
    type: 'residential',
    source: 'referral',
    status: 'active',
    email: '',
    phone: '',
    secondaryPhone: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    postalCode: '',
    notes: '',
    birthday: '',
    lat: null,
    lng: null,
  }
}

export function formatClientBirthday(value?: string) {
  if (!value) return '—'
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return value
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12))
  return date.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function clientLocationRefs(client: {
  locationId?: ClientLocationRef | string | null
  locationIds?: Array<ClientLocationRef | string> | null
}) {
  const listed = (client.locationIds ?? []).filter(Boolean)
  if (listed.length) return listed
  return client.locationId ? [client.locationId] : []
}

export function clientLocationIds(client: {
  locationId?: ClientLocationRef | string | null
  locationIds?: Array<ClientLocationRef | string> | null
}) {
  return clientLocationRefs(client).map((location) =>
    typeof location === 'string' ? location : location._id,
  )
}

export function clientToForm(client: ClientRecord): ClientFormValues {
  return {
    name: client.name,
    locationIds: clientLocationIds(client),
    type: client.type,
    source: client.source,
    status: client.status,
    email: client.email ?? '',
    phone: formatPhone(client.phone),
    secondaryPhone: formatPhone(client.secondaryPhone),
    addressLine1: client.address?.line1 ?? '',
    addressLine2: client.address?.line2 ?? '',
    city: client.address?.city ?? '',
    state: client.address?.state ?? '',
    postalCode: client.address?.postalCode ?? '',
    notes: client.notes ?? '',
    birthday: client.birthday ?? '',
    lat: addressLatLng(client.address)?.lat ?? null,
    lng: addressLatLng(client.address)?.lng ?? null,
  }
}

export function formToPayload(form: ClientFormValues) {
  return {
    name: form.name,
    locationIds: form.locationIds,
    type: form.type,
    source: form.source,
    status: form.status,
    email: form.email || undefined,
    phone: storedPhone(form.phone),
    secondaryPhone: storedPhone(form.secondaryPhone),
    notes: form.notes || undefined,
    birthday: form.birthday || null,
    address: {
      line1: form.addressLine1 || undefined,
      line2: form.addressLine2 || undefined,
      city: form.city || undefined,
      state: form.state || undefined,
      postalCode: form.postalCode || undefined,
      lat: form.lat,
      lng: form.lng,
    },
  }
}

/** Compact street when line1 was filled with a long geocoder label. */
function shortStreet(line1?: string) {
  const value = line1?.trim()
  if (!value) return undefined
  if (value.split(',').length > 3 || value.length > 72) {
    return value.split(',')[0]?.trim() || value
  }
  return value
}

export function formatClientAddress(address?: ClientAddress) {
  if (!address) return '—'
  const parts = [
    shortStreet(address.line1),
    address.line2?.trim(),
    address.city?.trim(),
    address.state?.trim(),
    address.postalCode?.trim(),
  ].filter(Boolean) as string[]
  const unique: string[] = []
  for (const part of parts) {
    if (unique.some((row) => row.toLowerCase() === part.toLowerCase())) continue
    unique.push(part)
  }
  return unique.join(', ') || '—'
}

export function clientLocationName(client: ClientRecord) {
  const names = clientLocationRefs(client)
    .map((location) => (typeof location === 'string' ? '' : location.name))
    .filter(Boolean)
  return names.join(', ') || '—'
}
