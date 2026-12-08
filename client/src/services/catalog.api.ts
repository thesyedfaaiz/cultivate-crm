import type { MaterialRecord, PartnerRecord, ServiceRecord, VendorRecord } from '../types/catalog'
import type { Page } from './pagination'
import { get, patch, post, query } from './http'
import type {
  CatalogService,
  MaterialPayload,
  PartnerPayload,
  ServicePayload,
  SuggestRecipeQuantitiesPayload,
  SuggestRecipeQuantitiesResult,
  VendorPayload,
} from './catalog.types'

export const catalogApi: CatalogService = {
  listServices(options = {}) {
    return get<Page<ServiceRecord>>(`/catalog/services${query(options)}`)
  },
  getService(serviceId: string) {
    return get<ServiceRecord>(`/catalog/services/${serviceId}`)
  },
  createService(payload: ServicePayload) {
    return post<ServiceRecord>('/catalog/services', payload)
  },
  updateService(serviceId: string, payload: ServicePayload) {
    return patch<ServiceRecord>(`/catalog/services/${serviceId}`, payload)
  },
  suggestRecipeQuantities(payload: SuggestRecipeQuantitiesPayload) {
    return post<SuggestRecipeQuantitiesResult>('/catalog/services/recipe-quantities', payload)
  },
  listMaterials(options = {}) {
    return get<Page<MaterialRecord>>(`/catalog/materials${query(options)}`)
  },
  createMaterial(payload: MaterialPayload) {
    return post<MaterialRecord>('/catalog/materials', payload)
  },
  updateMaterial(materialId: string, payload: MaterialPayload) {
    return patch<MaterialRecord>(`/catalog/materials/${materialId}`, payload)
  },
  listVendors(options = {}) {
    return get<Page<VendorRecord>>(`/catalog/vendors${query(options)}`)
  },
  getVendor(vendorId: string) {
    return get<VendorRecord>(`/catalog/vendors/${vendorId}`)
  },
  createVendor(payload: VendorPayload) {
    return post<VendorRecord>('/catalog/vendors', payload)
  },
  updateVendor(vendorId: string, payload: VendorPayload) {
    return patch<VendorRecord>(`/catalog/vendors/${vendorId}`, payload)
  },
  listPartners(options = {}) {
    return get<Page<PartnerRecord>>(`/catalog/partners${query(options)}`)
  },
  getPartner(partnerId: string) {
    return get<PartnerRecord>(`/catalog/partners/${partnerId}`)
  },
  createPartner(payload: PartnerPayload) {
    return post<PartnerRecord>('/catalog/partners', payload)
  },
  updatePartner(partnerId: string, payload: PartnerPayload) {
    return patch<PartnerRecord>(`/catalog/partners/${partnerId}`, payload)
  },
}
