export const CATALOG_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'prospect', label: 'Prospect' },
  { value: 'inactive', label: 'Inactive' },
] as const

export type CatalogStatus = (typeof CATALOG_STATUSES)[number]['value']

export const VENDOR_CATEGORIES = [
  'Concrete (ready mix)',
  'Decking',
  'Fencing & gates',
  'Framing / lumber',
  'Irrigation & water',
  'Landscape materials',
  'Lighting (outdoor)',
  'Other',
  'Pavers & stone',
  'Plants & trees',
  'Turf & sod',
] as const

export const MATERIAL_CATEGORIES = [
  'Concrete',
  'Drainage',
  'Fence, deck & framing',
  'Gravel, mulch & soil',
  'Irrigation',
  'Landscape lighting',
  'Masonry & setting materials',
  'Outdoor features',
  'Outdoor kitchen & fire',
  'Pavers & stone',
  'Pavers & stone (install materials)',
  'Plants & trees',
  'Pools & spas',
  'Reinforcement & forms',
  'Retaining walls',
  'Turf & sod',
] as const

export const SERVICE_CATEGORIES = [
  'Concrete',
  'Drainage',
  'Gravel, mulch & soil',
  'Irrigation',
  'Landscape lighting',
  'Outdoor features',
  'Pavers & stone',
  'Plants & trees',
  'Pools & spas',
  'Retaining walls',
  'Structures',
  'Turf & sod',
] as const

export const PARTNER_SPECIALTIES = [
  'ADU, General contractor',
  'Architect / design',
  'Artificial turf',
  'Concrete',
  'Concrete, Flooring & tile',
  'Decking',
  'Demolition',
  'Developer',
  'Drainage',
  'Electrical',
  'Fencing & gates',
  'Flooring & tile',
  'General contractor',
  'General contractor, ADU',
  'Glass & mirrors',
  'Grading & excavation',
  'HVAC',
  'Irrigation & lighting',
  'Irrigation & lighting, Landscaping',
  'Irrigation & lighting, Outdoor structures',
  'Landscaping',
  'Landscaping, Grading & excavation',
  'Landscaping, Irrigation & lighting',
  'Landscaping, Pool builder',
  'Maintenance',
  'Masonry & pavers',
  'Outdoor structures',
  'Painting',
  'Painting & finishes',
  'Plumbing',
  'Pool builder',
  'Property management',
] as const

export function catalogStatusLabel(status: string | undefined) {
  return CATALOG_STATUSES.find((item) => item.value === status)?.label ?? 'Active'
}

/** Name stays the choice. Category and catalog unit sit on the line under it and are searchable. */
export function materialPickerOption(material: {
  _id: string
  name: string
  category?: string | null
  defaultUnit?: string | null
}) {
  const detail = [material.category?.trim(), material.defaultUnit?.trim()].filter(Boolean).join(' · ')
  return {
    value: material._id,
    label: material.name,
    description: detail,
  }
}
