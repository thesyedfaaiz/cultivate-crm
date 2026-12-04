import { profitOnCostPercent, type QuoteLine } from '../types/quote'

/**
 * Same cost and sell rules as server `computeLine`.
 * Profit % is markup on the full line cost. The last edited field is the driver:
 * profit sets the pre-discount sell, and sell sets the profit.
 */
export type PriceLine = Pick<
  QuoteLine,
  | 'kind'
  | 'quantity'
  | 'unitCost'
  | 'unitSell'
  | 'labourCost'
  | 'overheadPercent'
  | 'materials'
  | 'extras'
  | 'discountType'
  | 'discountValue'
> & {
  marginMode?: QuoteLine['marginMode']
  marginPercentInput?: number
  targetMarkupPercent?: number
  sellTotalInput?: number
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function quoteLineAmounts(line: PriceLine) {
  const quantity = Math.max(0, line.quantity || 0)
  const qtyFactor = line.kind === 'simple' ? quantity : Math.max(quantity, 1)
  const labourCost = Math.max(0, line.labourCost || 0)
  const extrasTotal = (line.extras ?? []).reduce((sum, item) => sum + Math.max(0, item.amount || 0), 0)

  let materialsCost = 0
  if (line.kind === 'material') {
    for (const item of line.materials ?? []) {
      const wastagePercent = Math.max(0, item.wastagePercent ?? 0)
      const baseQty = item.added ? Math.max(0, item.qtyPerUnit) : quantity * item.qtyPerUnit
      const materialQty = baseQty * (1 + wastagePercent / 100)
      materialsCost += materialQty * Math.max(0, item.rate)
    }
  }

  const directCost =
    line.kind === 'material' ? materialsCost : Math.max(0, line.unitCost || 0) * qtyFactor
  const overheadPercent = line.kind === 'material' ? Math.max(0, line.overheadPercent || 0) : 0
  const base = directCost + labourCost + extrasTotal
  const overheadRaw = line.kind === 'material' ? base * (overheadPercent / 100) : 0
  const lineCost = roundMoney(base + overheadRaw)

  const marginMode = line.marginMode ?? (line.kind === 'material' ? 'margin_percent' : 'sell')
  const typedProfit = line.marginPercentInput ?? line.targetMarkupPercent ?? 0
  let sellBefore = 0
  if (marginMode === 'margin_percent') {
    sellBefore = lineCost * (1 + (Number.isFinite(typedProfit) ? typedProfit : 0) / 100)
  } else if (typeof line.sellTotalInput === 'number' && Number.isFinite(line.sellTotalInput)) {
    sellBefore = line.sellTotalInput
  } else {
    sellBefore = (line.unitSell || 0) * qtyFactor
  }
  sellBefore = roundMoney(Math.max(0, sellBefore))

  const discountValue = Math.max(0, line.discountValue || 0)
  let discount = 0
  if (line.discountType === 'percent') discount = sellBefore * (discountValue / 100)
  else if (line.discountType === 'amount') discount = Math.min(discountValue, sellBefore)
  discount = roundMoney(discount)

  const profit = marginMode === 'margin_percent' ? typedProfit : profitOnCostPercent(lineCost, sellBefore)

  return {
    directCost: roundMoney(directCost),
    labourCost: roundMoney(labourCost),
    materialsCost: roundMoney(materialsCost),
    extrasTotal: roundMoney(extrasTotal),
    overheadAmount: roundMoney(overheadRaw),
    lineCost,
    sellBefore,
    lineSell: roundMoney(Math.max(0, sellBefore - discount)),
    discount,
    profit,
    marginMode,
    qtyFactor,
  }
}
