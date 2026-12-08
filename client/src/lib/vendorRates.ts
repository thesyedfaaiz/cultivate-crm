import type { VendorRecord } from '../types/catalog'
import type { QuoteLineExtra, QuoteLineMaterial } from '../types/quote'

export function vendorServesLocation(vendor: VendorRecord, locationId: string | undefined) {
  if (!locationId) return false
  return (vendor.locationIds ?? []).includes(locationId)
}

type PricedMaterial = {
  materialId?: string
  materialName: string
  vendorId?: string
  vendorName?: string
  rateSource?: string
  rate?: number
  stock?: number
  materialUnit?: string
  rateUpdatedAt?: string
}

/** A branch price for this material. A rate with no branch still applies at every branch the vendor serves. */
export function branchVendorRate(
  vendor: VendorRecord,
  material: { materialId?: string; materialName: string },
  locationId: string | undefined,
) {
  if (!locationId || !vendorServesLocation(vendor, locationId)) return undefined
  const name = material.materialName.trim().toLowerCase()
  const matches = vendor.materials.filter((item) =>
    material.materialId
      ? item.materialId === material.materialId
      : item.materialName.trim().toLowerCase() === name,
  )
  return (
    matches.find((item) => item.locationId === locationId) ??
    matches.find((item) => !item.locationId)
  )
}

/** Vendors for this quote branch, plus a vendor already chosen on this material. */
export function offersForBranch(
  vendors: VendorRecord[],
  material: PricedMaterial,
  locationId: string | undefined,
) {
  const local = vendors.filter((vendor) => vendorServesLocation(vendor, locationId))
  const offers = vendorOffers(local, material, locationId)
  if (
    material.rateSource === 'vendor' &&
    material.vendorId &&
    !offers.some((offer) => offer.vendor._id === material.vendorId)
  ) {
    const chosen = vendors.find((vendor) => vendor._id === material.vendorId)
    if (!chosen) return offers
    const matched = branchVendorRate(chosen, material, locationId)
    if (matched) return [{ vendor: chosen, rate: matched }, ...offers]
    return [
      {
        vendor: chosen,
        rate: {
          materialId: material.materialId ?? '',
          materialName: material.materialName,
          rate: material.rate ?? 0,
          stock: material.stock ?? 0,
          unit: material.materialUnit ?? '',
          locationId,
          rateUpdatedAt: material.rateUpdatedAt,
        },
      },
      ...offers,
    ]
  }
  return offers
}

export function vendorOffers(
  vendors: VendorRecord[],
  material: { materialId?: string; materialName: string },
  locationId?: string,
) {
  return vendors.flatMap((vendor) => {
    const rate = branchVendorRate(vendor, material, locationId)
    if (!rate) return []
    return [{ vendor, rate }]
  })
}

/** Point a recipe line at this branch's vendor prices. A vendor with no row here falls back to the material's own cost. */
export function alignLineVendorRates<
  T extends { kind: string; materials: QuoteLineMaterial[]; extras: QuoteLineExtra[] },
>(
  line: T,
  vendors: VendorRecord[],
  locationId: string | undefined,
  manualCostFor: (materialId?: string) => number | undefined,
): T {
  if (line.kind !== 'material') return line
  let changed = false
  const materials = line.materials.map((item) => {
    if (item.rateSource !== 'vendor' || !item.vendorId) return item
    const vendor = vendors.find((entry) => entry._id === item.vendorId)
    const rate = vendor ? branchVendorRate(vendor, item, locationId) : undefined
    if (!vendor || !rate) {
      changed = true
      return {
        ...item,
        rateSource: 'manual' as const,
        vendorId: undefined,
        vendorName: undefined,
        rateUpdatedAt: undefined,
        stock: undefined,
        rate: manualCostFor(item.materialId) ?? item.rate,
      }
    }
    if (
      item.rate === rate.rate &&
      item.vendorName === vendor.name &&
      (item.stock ?? rate.stock) === rate.stock &&
      item.rateUpdatedAt === rate.rateUpdatedAt
    ) {
      return item
    }
    changed = true
    return {
      ...item,
      rateSource: 'vendor' as const,
      vendorId: vendor._id,
      vendorName: vendor.name,
      rate: rate.rate,
      stock: rate.stock,
      rateUpdatedAt: rate.rateUpdatedAt,
    }
  })
  if (!changed) return line
  return withVendorFreight({ ...line, materials }, vendors)
}

export function isRateStale(rateUpdatedAt: string | undefined, staleDays: number) {
  if (!rateUpdatedAt) return false
  const updated = new Date(rateUpdatedAt).getTime()
  if (Number.isNaN(updated)) return false
  return Date.now() - updated > staleDays * 24 * 60 * 60 * 1000
}

export function withVendorFreight<
  T extends { kind: string; materials: QuoteLineMaterial[]; extras: QuoteLineExtra[] },
>(line: T, vendors: VendorRecord[]): T {
  if (line.kind !== 'material') return line
  if ('partnerId' in line && line.partnerId) {
    return { ...line, extras: (line.extras ?? []).filter((item) => item.source !== 'freight') }
  }
  const manual = (line.extras ?? []).filter((item) => item.source !== 'freight')
  const seen = new Set<string>()
  const freight: QuoteLineExtra[] = []
  for (const material of line.materials) {
    if (material.rateSource !== 'vendor' || !material.vendorId || seen.has(material.vendorId)) continue
    seen.add(material.vendorId)
    const vendor = vendors.find((item) => item._id === material.vendorId)
    const amount = vendor?.freightAmount ?? 0
    if (amount <= 0) continue
    freight.push({
      label: `Delivery — ${vendor?.name ?? material.vendorName ?? 'Vendor'}`,
      amount,
      source: 'freight',
      vendorId: material.vendorId,
    })
  }
  return { ...line, extras: [...manual, ...freight] }
}
