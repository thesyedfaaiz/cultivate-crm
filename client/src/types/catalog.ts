export type ServiceCategory =
  | 'landscape'
  | 'hardscape'
  | 'pool'
  | 'construction'
  | 'inspection'
  | 'other'

export type ServiceUnit = 'SF' | 'LF' | 'EA' | 'CY' | 'HR' | 'LS' | 'JOB'
export type PricingMode = 'simple' | 'material' | 'stage'

export interface ServiceRecipeItem {
  _id?: string
  materialName: string
  qtyPerUnit: number
  materialUnit?: string
  wastagePercent?: number
  manualCost?: number
}

export interface ServiceRecord {
  _id: string
  name: string
  category: ServiceCategory
  unit: ServiceUnit
  pricingMode: PricingMode
  description?: string
  costPrice: number
  sellPrice: number
  recipe: ServiceRecipeItem[]
  isActive: boolean
}

export const SERVICE_CATEGORY_OPTIONS: Array<{ value: ServiceCategory; label: string }> = [
  { value: 'landscape', label: 'Landscape' },
  { value: 'hardscape', label: 'Hardscape' },
  { value: 'pool', label: 'Pool' },
  { value: 'construction', label: 'Construction' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'other', label: 'Other' },
]

export const SERVICE_UNIT_OPTIONS: ServiceUnit[] = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB']

export const PRICING_MODE_OPTIONS: Array<{ value: PricingMode; label: string }> = [
  { value: 'simple', label: 'Simple rate' },
  { value: 'material', label: 'Material-based' },
  { value: 'stage', label: 'Stage-based' },
]
