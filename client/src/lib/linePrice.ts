import { isLumpUnit } from './workCatalog'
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
  unit?: string
  partnerId?: string
  partnerRate?: number
  partnerUnit?: string
}

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Measured lines use the typed quantity, including a half. A custom line with no quantity still counts as 1. */
export function lineQtyFactor(kind: PriceLine['kind'], quantity: number) {
  if (kind === 'custom') return quantity > 0 ? quantity : 1
  return quantity
}

/** Cents of the rate, times quantity, then cents again. The formula and the total use this same product. */
export function extendRate(rate: number, quantity: number) {
  return roundMoney(roundMoney(rate) * quantity)
}

function snapSellToUnit(total: number, quantity: number) {
  if (!(quantity > 0) || quantity === 1) return total
  const unit = roundMoney(total / quantity)
  return roundMoney(unit * quantity)
}

export function quoteLineAmounts(line: PriceLine) {
  const quantity = isLumpUnit(line.unit) ? 1 : Math.max(0, line.quantity || 0)
  const qtyFactor = isLumpUnit(line.unit) ? 1 : lineQtyFactor(line.kind, quantity)
  const labourRate = Math.max(0, line.labourCost || 0)
  const labourQty = qtyFactor
  const labourTotal = extendRate(labourRate, labourQty)
  const extrasTotal = (line.extras ?? []).reduce(
    (sum, item) => sum + roundMoney(Math.max(0, item.amount || 0)),
    0,
  )

  let materialsCost = 0
  if (line.kind === 'material') {
    for (const item of line.materials ?? []) {
      const wastagePercent = Math.max(0, item.wastagePercent ?? 0)
      const baseQty = item.added ? Math.max(0, item.qtyPerUnit) : quantity * item.qtyPerUnit
      const materialQty = baseQty * (1 + wastagePercent / 100)
      materialsCost += roundMoney(materialQty * Math.max(0, item.rate))
    }
  }

  const usePartner = Boolean(line.partnerId) && Number.isFinite(line.partnerRate)
  const directCost = usePartner
    ? extendRate(line.partnerRate ?? 0, qtyFactor)
    : line.kind === 'material'
      ? materialsCost
      : extendRate(line.unitCost || 0, qtyFactor)
  const overheadPercent = line.kind === 'material' && !usePartner ? Math.max(0, line.overheadPercent || 0) : 0
  const base = directCost + labourTotal + extrasTotal
  const overheadAmount = line.kind === 'material' && !usePartner ? roundMoney(base * (overheadPercent / 100)) : 0
  const lineCost = roundMoney(base + overheadAmount)

  const marginMode = line.marginMode ?? (line.kind === 'material' ? 'margin_percent' : 'sell')
  const typedProfit = line.marginPercentInput ?? line.targetMarkupPercent ?? 0
  let sellBefore = 0
  if (marginMode === 'margin_percent') {
    const raw = roundMoney(lineCost * (1 + (Number.isFinite(typedProfit) ? typedProfit : 0) / 100))
    sellBefore = snapSellToUnit(Math.max(0, raw), qtyFactor)
  } else if (typeof line.sellTotalInput === 'number' && Number.isFinite(line.sellTotalInput)) {
    sellBefore = line.sellTotalInput
  } else {
    sellBefore = extendRate(line.unitSell || 0, qtyFactor)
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
    labourCost: roundMoney(labourRate),
    labourQty,
    labourTotal: roundMoney(labourTotal),
    materialsCost: roundMoney(materialsCost),
    extrasTotal: roundMoney(extrasTotal),
    overheadAmount,
    lineCost,
    sellBefore,
    lineSell: roundMoney(Math.max(0, sellBefore - discount)),
    discount,
    profit,
    marginMode,
    qtyFactor,
  }
}

/**
 * Numbers for the outdoor cost and sell boxes.
 * A measured line shows the rate. The line total multiplies it by quantity.
 * LS and JOB show one amount. A material recipe shows its extended cost.
 */
export function outdoorEditorAmounts(line: PriceLine, amounts: ReturnType<typeof quoteLineAmounts>) {
  const lump = isLumpUnit(line.unit)
  const partner = Boolean(line.partnerId)
  const recipeCost = line.kind === 'material' && !partner
  const costQuantity = lump || recipeCost ? 1 : amounts.qtyFactor
  const sellQuantity = lump ? 1 : amounts.qtyFactor
  return {
    cost: partner
      ? Math.max(0, line.partnerRate ?? 0)
      : recipeCost
        ? amounts.directCost
        : Math.max(0, line.unitCost || 0),
    sell: sellQuantity > 0 ? roundMoney(amounts.sellBefore / sellQuantity) : Math.max(0, line.unitSell || 0),
    costQuantity,
    sellQuantity,
    showCostFormula: costQuantity > 0 && costQuantity !== 1,
    showSellFormula: sellQuantity > 0 && sellQuantity !== 1,
  }
}

/** Same quote rollup as the server preview: sell before discount, then tax on the discounted sell. */
export function summarizeQuoteLines(lines: PriceLine[], taxPercent: number) {
  let subtotal = 0
  let totalDiscount = 0
  let totalCost = 0
  let sellAfterDiscount = 0
  for (const line of lines) {
    const amounts = quoteLineAmounts(line)
    subtotal += amounts.sellBefore
    totalDiscount += amounts.discount
    totalCost += amounts.lineCost
    sellAfterDiscount += amounts.lineSell
  }
  subtotal = roundMoney(subtotal)
  totalDiscount = roundMoney(totalDiscount)
  totalCost = roundMoney(totalCost)
  sellAfterDiscount = roundMoney(sellAfterDiscount)
  const taxAmount = roundMoney(sellAfterDiscount * (Math.max(0, taxPercent) / 100))
  const totalMargin = roundMoney(sellAfterDiscount - totalCost)
  return {
    subtotal,
    totalDiscount,
    totalCost,
    totalMargin,
    taxAmount,
    grandTotal: roundMoney(sellAfterDiscount + taxAmount),
    averageMarginPercent: totalCost > 0 ? roundMoney((totalMargin / totalCost) * 100) : 0,
    needsApproval: false,
  }
}
