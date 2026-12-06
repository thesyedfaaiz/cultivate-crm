import type { VendorRecord } from '../types/catalog'
import type { QuoteLineExtra, QuoteLineMaterial } from '../types/quote'

export function vendorServesLocation(vendor: VendorRecord, locationId: string | undefined) {
  if (!locationId) return false
  return (vendor.locationIds ?? []).includes(locationId)
}

/** Vendors for this quote branch, plus a vendor already chosen on this material. */
export function offersForBranch(
  vendors: VendorRecord[],
  material: { materialId?: string; materialName: string; vendorId?: string; rateSource?: string },
  locationId: string | undefined,
) {
  const local = vendors.filter((vendor) => vendorServesLocation(vendor, locationId))
  const offers = vendorOffers(local, material)
  if (
    material.rateSource === 'vendor' &&
    material.vendorId &&
    !offers.some((offer) => offer.vendor._id === material.vendorId)
  ) {
    return [...vendorOffers(vendors.filter((vendor) => vendor._id === material.vendorId), material), ...offers]
  }
  return offers
}

export function vendorOffers(
  vendors: VendorRecord[],
  material: { materialId?: string; materialName: string },
) {
  const name = material.materialName.trim().toLowerCase()
  return vendors.flatMap((vendor) => {
    const rate = vendor.materials.find((item) =>
      material.materialId
        ? item.materialId === material.materialId
        : item.materialName.trim().toLowerCase() === name,
    )
    if (!rate) return []
    return [{ vendor, rate }]
  })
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
