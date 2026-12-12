import type { MaterialRecord, PartnerRecord, ServiceRecord, VendorRecord } from '../types/catalog'
import type { Page, PageParams } from './pagination'

export type ServicePayload = Record<string, unknown>
export type MaterialPayload = Record<string, unknown>
export type VendorPayload = Record<string, unknown>
export type PartnerPayload = Record<string, unknown>

export interface CatalogListParams {
  q?: string
  activeOnly?: boolean
}

export interface SuggestRecipeQuantitiesPayload {
  serviceId?: string
  name: string
  category: string
  workType: string
  projectTypes?: string[]
  unit: string
  description?: string
  materialIds: string[]
}

export interface SuggestRecipeQuantitiesResult {
  quantities: Array<{ materialId: string; qtyPerUnit: number; wastagePercent: number }>
}

export interface CatalogService {
  listServices(options?: { activeOnly?: boolean; q?: string; workType?: string; category?: string } & PageParams): Promise<Page<ServiceRecord>>
  getService(serviceId: string): Promise<ServiceRecord>
  createService(payload: ServicePayload): Promise<ServiceRecord>
  updateService(serviceId: string, payload: ServicePayload): Promise<ServiceRecord>
  suggestRecipeQuantities(payload: SuggestRecipeQuantitiesPayload): Promise<SuggestRecipeQuantitiesResult>
  listMaterials(options?: CatalogListParams & PageParams & { category?: string }): Promise<Page<MaterialRecord>>
  createMaterial(payload: MaterialPayload): Promise<MaterialRecord>
  updateMaterial(materialId: string, payload: MaterialPayload): Promise<MaterialRecord>
  listVendors(options?: CatalogListParams & PageParams & { locationId?: string }): Promise<Page<VendorRecord>>
  getVendor(vendorId: string): Promise<VendorRecord>
  createVendor(payload: VendorPayload): Promise<VendorRecord>
  updateVendor(vendorId: string, payload: VendorPayload): Promise<VendorRecord>
  listPartners(
    options?: CatalogListParams &
      PageParams & {
        serviceId?: string
        role?: string
        type?: string
        specialty?: string
        status?: string
        locationId?: string
      },
  ): Promise<Page<PartnerRecord>>
  getPartner(partnerId: string): Promise<PartnerRecord>
  createPartner(payload: PartnerPayload): Promise<PartnerRecord>
  updatePartner(partnerId: string, payload: PartnerPayload): Promise<PartnerRecord>
}
