import type { ProjectSubtypeId, WorkTypeId } from '../lib/workCatalog'

export type ServiceUnit = 'SF' | 'LF' | 'EA' | 'CY' | 'HR' | 'LS' | 'JOB'
export type MaterialUnit =
  | ServiceUnit
  | 'TON'
  | 'BAG'
  | 'ROLL'
  | 'GAL'
  | 'BOX'
  | 'LB'
  | 'CF'
export type PricingMode = 'simple' | 'material'

export interface ServiceRecipeItem {
  _id?: string
  materialId?: string
  materialName: string
  qtyPerUnit: number
  materialUnit?: string
  wastagePercent?: number
  manualCost?: number
}

export interface MaterialRecord {
  _id: string
  name: string
  category?: string
  defaultUnit: MaterialUnit
  manualCost: number
  isActive: boolean
  createdAt?: string
}

export interface VendorRate {
  _id?: string
  materialId: string
  materialName: string
  /** Branch this price belongs to. Missing on rates saved before branch prices. */
  locationId?: string
  rate: number
  stock: number
  unit: string
  rateUpdatedAt?: string
}

export type PartnerRole = 'subcontractor' | 'designer'

export interface PartnerServiceRate {
  serviceId: string
  serviceName: string
  rate: number
  unit?: ServiceUnit
}

export type CatalogStatus = 'active' | 'prospect' | 'inactive'

export interface PartnerRecord {
  _id: string
  name: string
  roles: PartnerRole[]
  trade?: string
  trades?: string[]
  specialty?: string
  specialties?: string[]
  contactName?: string
  phone?: string
  email?: string
  locationIds?: string[]
  locations?: Array<{ _id: string; name: string }>
  status?: CatalogStatus
  notes?: string
  isActive: boolean
  services: PartnerServiceRate[]
  createdAt?: string
}

export interface VendorRecord {
  _id: string
  name: string
  contactName?: string
  phone?: string
  email?: string
  /** Offices this vendor supplies. */
  locationIds: string[]
  locations?: Array<{ _id: string; name: string }>
  categories?: string[]
  status?: CatalogStatus
  freightAmount: number
  notes?: string
  isActive: boolean
  materials: VendorRate[]
  createdAt?: string
}

/** Named steps copied onto a project when this service is sold. Weights sum to 100. */
export interface ServiceStageTemplate {
  name: string
  weight: number
  sortOrder?: number
}

export interface ServiceRecord {
  _id: string
  name: string
  category?: string
  workType: WorkTypeId
  projectTypes: ProjectSubtypeId[]
  unit: ServiceUnit
  pricingMode: PricingMode
  description?: string
  costPrice: number
  sellPrice: number
  recipe: ServiceRecipeItem[]
  /** Empty means the project starts with one stage named after the service. */
  stages?: ServiceStageTemplate[]
  isDesign?: boolean
  isActive: boolean
  createdAt?: string
}

export const SERVICE_UNIT_OPTIONS: ServiceUnit[] = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB']

/** Buy / recipe units — service sell units plus common supply packaging. */
export const MATERIAL_UNIT_OPTIONS: MaterialUnit[] = [
  ...SERVICE_UNIT_OPTIONS,
  'TON',
  'BAG',
  'ROLL',
  'GAL',
  'BOX',
  'LB',
  'CF',
]

export const PRICING_MODE_OPTIONS: Array<{ value: PricingMode; label: string }> = [
  { value: 'simple', label: 'Simple rate' },
  { value: 'material', label: 'Material-based' },
]
