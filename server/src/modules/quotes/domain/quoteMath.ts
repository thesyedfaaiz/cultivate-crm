import { isLumpUnit } from '../../../shared/workCatalog.js';
import { clientFacingScope } from './clientFacingScope.js';

export interface QuoteLineMaterialInput {
  materialId?: string;
  materialName: string;
  qtyPerUnit: number;
  materialUnit?: string;
  wastagePercent?: number;
  rate: number;
  rateSource?: 'manual' | 'vendor';
  vendorId?: string;
  vendorName?: string;
  rateUpdatedAt?: string;
  added?: boolean;
}

export interface QuoteLineExtraInput {
  label: string;
  amount: number;
  source?: 'manual' | 'freight';
  vendorId?: string;
}

export interface QuoteLineInput {
  kind: 'simple' | 'material' | 'custom';
  serviceId?: string;
  name: string;
  description?: string;
  unit?: string;
  quantity: number;
  unitCost?: number;
  unitSell?: number;
  /** Labour rate per unit. Multiplied by quantity in the line total. */
  labourCost?: number;
  overheadPercent?: number;
  materials?: QuoteLineMaterialInput[];
  extras?: QuoteLineExtraInput[];
  discountType?: 'none' | 'percent' | 'amount';
  discountValue?: number;
  marginMode?: 'margin_percent' | 'margin_amount' | 'sell';
  marginPercent?: number;
  marginAmount?: number;
  sellTotal?: number;
  /** Charge from the chosen subcontractor or designer. Replaces material or unit cost. */
  partnerId?: string;
  partnerName?: string;
  partnerRate?: number;
  /** LS and JOB stay one charge. Any other unit multiplies the rate by quantity. */
  partnerUnit?: string;
  /** Included work for a subcontractor line. Text only. Not priced. */
  inclusions?: string[];
}

export interface ComputedQuoteLine {
  kind: QuoteLineInput['kind'];
  serviceId?: string;
  name: string;
  description?: string;
  unit: string;
  quantity: number;
  unitCost: number;
  unitSell: number;
  materials: Array<{
    materialId?: string;
    materialName: string;
    qtyPerUnit: number;
    materialUnit: string;
    wastagePercent: number;
    materialQty: number;
    rate: number;
    cost: number;
    rateSource?: 'manual' | 'vendor';
    vendorId?: string;
    vendorName?: string;
    rateUpdatedAt?: string;
    /** Custom-added on the quote line (absolute qty); recipe rows omit this. */
    added?: boolean;
  }>;
  materialsCost: number;
  labourCost: number;
  extras: QuoteLineExtraInput[];
  extrasTotal: number;
  overheadPercent: number;
  overheadAmount: number;
  lineCost: number;
  discountType: 'none' | 'percent' | 'amount';
  discountValue: number;
  discountAmount: number;
  sellBeforeDiscount: number;
  lineSell: number;
  marginAmount: number;
  /** Realized profit % on cost: (sell − cost) ÷ cost. */
  marginPercent: number;
  /** Margin % on sell: (sell − cost) ÷ sell. Display-only companion to profit on cost. */
  marginOnSellPercent: number;
  /** Requested markup % when priced by margin_percent (survives penny rounding). */
  targetMarkupPercent?: number;
  lowMargin: boolean;
  clientLabel: string;
  clientScope: string;
  /** Pricing driver used for this line. Persisted so reopen does not flip sell and profit. */
  marginMode: 'margin_percent' | 'margin_amount' | 'sell';
  partnerId?: string;
  partnerName?: string;
  partnerRate?: number;
  partnerUnit?: string;
  /** Kept even when the subcontractor is cleared, so choosing one again restores the list. */
  inclusions: string[];
}

export interface ComputedQuoteTotals {
  lines: ComputedQuoteLine[];
  subtotal: number;
  totalDiscount: number;
  totalCost: number;
  totalMargin: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  averageMarginPercent: number;
  needsApproval: boolean;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Measured lines use the typed quantity, including a half. A custom line with no quantity still counts as 1. */
function lineQtyFactor(kind: QuoteLineInput['kind'], quantity: number) {
  if (kind === 'custom') return quantity > 0 ? quantity : 1;
  return quantity;
}

/** Cents of the rate, times quantity, then cents again. The formula and the total use this same product. */
function extendRate(rate: number, quantity: number) {
  return round2(round2(rate) * quantity);
}

/** A profit-driven sell is split per unit, then multiplied back so the shown rate times quantity is the charged sell. */
function snapSellToUnit(total: number, quantity: number) {
  if (!(quantity > 0) || quantity === 1) return total;
  const unit = round2(total / quantity);
  return round2(unit * quantity);
}

export function computeLine(
  input: QuoteLineInput,
  options: { defaultOverheadPercent: number; minMarginPercent: number },
): ComputedQuoteLine {
  // LS and JOB are one job. Quantity stays 1 so cost, labour, and sell are the whole line.
  const quantity = isLumpUnit(input.unit) ? 1 : Math.max(0, input.quantity || 0);
  const overheadPercent =
    input.overheadPercent === undefined ? options.defaultOverheadPercent : input.overheadPercent;
  const discountType = input.discountType ?? 'none';
  const discountValue = Math.max(0, input.discountValue ?? 0);

  let materialsCost = 0;
  const materials = (input.materials ?? []).map((item) => {
    const wastagePercent = Math.max(0, item.wastagePercent ?? 0);
    // Recipe rows are per unit of the service line. Custom-added rows (plants,
    // job extras) are absolute job quantities — do not multiply by line qty.
    const baseQty = item.added ? Math.max(0, item.qtyPerUnit) : quantity * item.qtyPerUnit;
    const materialQty = baseQty * (1 + wastagePercent / 100);
    const cost = round2(materialQty * Math.max(0, item.rate));
    materialsCost += cost;
    return {
      ...(item.materialId ? { materialId: item.materialId } : {}),
      materialName: item.materialName,
      qtyPerUnit: item.qtyPerUnit,
      materialUnit: item.materialUnit || 'EA',
      wastagePercent,
      materialQty: round2(materialQty),
      rate: item.rate,
      cost: round2(cost),
      ...(item.rateSource ? { rateSource: item.rateSource } : {}),
      ...(item.vendorId ? { vendorId: item.vendorId } : {}),
      ...(item.vendorName ? { vendorName: item.vendorName } : {}),
      ...(item.rateUpdatedAt ? { rateUpdatedAt: item.rateUpdatedAt } : {}),
      ...(item.added ? { added: true } : {}),
    };
  });

  // Labour is a rate per line unit. On an LS or JOB line the quantity is 1, so this is the whole labour amount.
  const labourRate = Math.max(0, input.labourCost ?? 0);
  const extras = (input.extras ?? []).map((item) => ({
    label: item.label,
    amount: Math.max(0, item.amount),
    ...(item.source ? { source: item.source } : {}),
    ...(item.vendorId ? { vendorId: item.vendorId } : {}),
  }));
  const extrasTotal = extras.reduce((sum, item) => sum + round2(item.amount), 0);

  let unitCost = Math.max(0, input.unitCost ?? 0);
  const partnerRate =
    input.partnerId && Number.isFinite(input.partnerRate)
      ? Math.max(0, input.partnerRate as number)
      : null;
  const qtyFactor = lineQtyFactor(input.kind, quantity);
  // Labour is a rate per unit. A custom line with no quantity counts as 1. On LS or JOB the quantity is 1.
  const labourQty = qtyFactor;
  const labourTotal = extendRate(labourRate, labourQty);
  const directCost =
    partnerRate != null
      ? extendRate(partnerRate, qtyFactor)
      : input.kind === 'material'
        ? materialsCost
        : extendRate(unitCost, qtyFactor);
  const base = directCost + labourTotal + extrasTotal;
  // Overhead is a percent of the rounded pieces, so the pieces add up to the line total.
  const overheadAmount =
    partnerRate == null && input.kind === 'material' ? round2(base * (overheadPercent / 100)) : 0;
  let lineCost = round2(base + overheadAmount);
  if (partnerRate == null && input.kind === 'material') {
    unitCost = quantity > 0 ? lineCost / quantity : lineCost;
  }

  let sellBeforeDiscount = 0;
  // Infer pricing intent: explicit unit/total sell wins over default margin %.
  const marginMode =
    input.marginMode ??
    (input.sellTotal !== undefined || input.unitSell !== undefined
      ? 'sell'
      : input.marginAmount !== undefined
        ? 'margin_amount'
        : 'margin_percent');

  let targetMarkupPercent: number | undefined;
  if (marginMode === 'sell') {
    if (input.sellTotal !== undefined) {
      sellBeforeDiscount = Math.max(0, input.sellTotal);
    } else {
      sellBeforeDiscount = extendRate(Math.max(0, input.unitSell ?? 0), qtyFactor);
    }
  } else if (marginMode === 'margin_amount') {
    sellBeforeDiscount = snapSellToUnit(
      round2(lineCost + Math.max(0, input.marginAmount ?? 0)),
      qtyFactor,
    );
  } else {
    const requested = input.marginPercent ?? 0;
    targetMarkupPercent = Number.isFinite(requested) ? requested : 0;
    sellBeforeDiscount = snapSellToUnit(
      round2(Math.max(0, lineCost * (1 + targetMarkupPercent / 100))),
      qtyFactor,
    );
  }

  sellBeforeDiscount = round2(Math.max(0, sellBeforeDiscount));

  let discountAmount = 0;
  if (discountType === 'percent') {
    discountAmount = sellBeforeDiscount * (discountValue / 100);
  } else if (discountType === 'amount') {
    discountAmount = Math.min(discountValue, sellBeforeDiscount);
  }
  discountAmount = round2(discountAmount);

  const lineSell = round2(Math.max(0, sellBeforeDiscount - discountAmount));
  const marginAmount = round2(lineSell - lineCost);
  // Profit % is on cost (markup). Margin on sell is the companion read-only metric.
  const marginPercent = lineCost > 0 ? round2((marginAmount / lineCost) * 100) : 0;
  const marginOnSellPercent = lineSell > 0 ? round2((marginAmount / lineSell) * 100) : 0;
  const unitSell = quantity > 0 ? round2(lineSell / quantity) : lineSell;

  const unit = input.unit || (input.kind === 'custom' ? 'LS' : 'EA');

  return {
    kind: input.kind,
    serviceId: input.serviceId,
    name: input.name,
    description: input.description,
    unit,
    quantity,
    unitCost: round2(unitCost),
    unitSell,
    materials,
    materialsCost: round2(materialsCost),
    labourCost: round2(labourRate),
    extras,
    extrasTotal: round2(extrasTotal),
    overheadPercent,
    overheadAmount,
    lineCost,
    discountType,
    discountValue,
    discountAmount,
    sellBeforeDiscount,
    lineSell,
    marginAmount,
    marginPercent,
    marginOnSellPercent,
    ...(targetMarkupPercent !== undefined ? { targetMarkupPercent } : {}),
    lowMargin: marginPercent < options.minMarginPercent,
    clientLabel: input.name,
    marginMode,
    ...(input.partnerId
      ? {
          partnerId: input.partnerId,
          ...(input.partnerName ? { partnerName: input.partnerName } : {}),
          partnerRate: partnerRate ?? 0,
          ...(input.partnerUnit ? { partnerUnit: input.partnerUnit } : {}),
        }
      : {}),
    clientScope: clientFacingScope({
      kind: input.kind,
      quantity,
      unit,
      description: input.description,
    }),
    inclusions: (input.inclusions ?? [])
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 40),
  };
}

export function computeQuoteTotals(
  linesInput: QuoteLineInput[],
  options: { taxPercent: number; defaultOverheadPercent: number; minMarginPercent: number },
): ComputedQuoteTotals {
  const lines = linesInput.map((line) =>
    computeLine(line, {
      defaultOverheadPercent: options.defaultOverheadPercent,
      minMarginPercent: options.minMarginPercent,
    }),
  );

  const subtotal = round2(lines.reduce((sum, line) => sum + line.sellBeforeDiscount, 0));
  const totalDiscount = round2(lines.reduce((sum, line) => sum + line.discountAmount, 0));
  const totalCost = round2(lines.reduce((sum, line) => sum + line.lineCost, 0));
  const sellAfterDiscount = round2(lines.reduce((sum, line) => sum + line.lineSell, 0));
  const totalMargin = round2(sellAfterDiscount - totalCost);
  const taxPercent = Math.max(0, options.taxPercent);
  const taxAmount = round2(sellAfterDiscount * (taxPercent / 100));
  const grandTotal = round2(sellAfterDiscount + taxAmount);
  // Quote-level estimated profit % is also on cost.
  const averageMarginPercent = totalCost > 0 ? round2((totalMargin / totalCost) * 100) : 0;

  return {
    lines,
    subtotal,
    totalDiscount,
    totalCost,
    totalMargin,
    taxPercent,
    taxAmount,
    grandTotal,
    averageMarginPercent,
    needsApproval: lines.some((line) => line.lowMargin),
  };
}
