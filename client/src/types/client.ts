export type ClientType = 'residential' | 'commercial' | 'hoa' | 'estate'
export type ClientSource = 'referral' | 'web' | 'ad' | 'walk_in' | 'partner' | 'other'
export type ClientStatus = 'active' | 'inactive' | 'prospect'

export interface ClientAddress {
  line1?: string
  line2?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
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
  locationId: string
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
    locationId,
    type: 'residential',
    source: 'other',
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
  }
}

export function clientToForm(client: ClientRecord): ClientFormValues {
  const locationId =
    typeof client.locationId === 'string' ? client.locationId : client.locationId._id
  return {
    name: client.name,
    locationId,
    type: client.type,
    source: client.source,
    status: client.status,
    email: client.email ?? '',
    phone: client.phone ?? '',
    secondaryPhone: client.secondaryPhone ?? '',
    addressLine1: client.address?.line1 ?? '',
    addressLine2: client.address?.line2 ?? '',
    city: client.address?.city ?? '',
    state: client.address?.state ?? '',
    postalCode: client.address?.postalCode ?? '',
    notes: client.notes ?? '',
  }
}

export function formToPayload(form: ClientFormValues) {
  return {
    name: form.name,
    locationId: form.locationId,
    type: form.type,
    source: form.source,
    status: form.status,
    email: form.email || undefined,
    phone: form.phone || undefined,
    secondaryPhone: form.secondaryPhone || undefined,
    notes: form.notes || undefined,
    address: {
      line1: form.addressLine1 || undefined,
      line2: form.addressLine2 || undefined,
      city: form.city || undefined,
      state: form.state || undefined,
      postalCode: form.postalCode || undefined,
    },
  }
}

export function formatClientAddress(address?: ClientAddress) {
  if (!address) return '—'
  const line = [address.line1, address.city, address.state, address.postalCode]
    .filter(Boolean)
    .join(', ')
  return line || '—'
}

export function clientLocationName(client: ClientRecord) {
  if (typeof client.locationId === 'string') return '—'
  return client.locationId?.name ?? '—'
}
