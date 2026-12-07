/**
 * Manual verification suite for quote calculations.
 * Run: npx tsx src/modules/quotes/domain/quoteMath.verify.ts
 */
import { quoteLineUnitChoices, quoteLineUnitError } from '../../../shared/workCatalog.js';
import { computeLine, computeQuoteTotals, type QuoteLineInput } from './quoteMath.js';

const opts = { defaultOverheadPercent: 10, minMarginPercent: 20 };
let passed = 0;
let failed = 0;
const failures: string[] = [];
const notes: string[] = [];

function assert(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    const msg = detail ? `${name} — ${detail}` : name;
    failures.push(msg);
    console.log(`  FAIL  ${msg}`);
  }
}

function nearly(a: number, b: number, eps = 0.011) {
  return Math.abs(a - b) <= eps;
}

function section(title: string) {
  console.log(`\n=== ${title} ===`);
}

// --- Client-side helpers mirrored for cross-check ---
function profitOnCostPercent(cost: number, sell: number) {
  if (!(cost > 0)) return 0;
  return Number((((sell - cost) / cost) * 100).toFixed(2));
}
function marginOnSellPercent(cost: number, sell: number) {
  if (!(sell > 0)) return 0;
  return Number((((sell - cost) / sell) * 100).toFixed(2));
}

section('1. Material cost build-up (materials + wastage + labour + extras + overhead)');
{
  // qty=100 SF, gravel 0.05 CY/SF @ $40, 10% wastage, labour $200, extra $50, OH 10%
  const line = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: 100,
      unit: 'SF',
      labourCost: 200,
      overheadPercent: 10,
      materials: [
        {
          materialName: 'Base Gravel',
          qtyPerUnit: 0.05,
          materialUnit: 'CY',
          wastagePercent: 10,
          rate: 40,
        },
      ],
      extras: [{ label: 'Disposal', amount: 50, source: 'manual' }],
      marginMode: 'margin_percent',
      marginPercent: 50,
    },
    opts,
  );

  // materialQty = 100 * 0.05 * 1.10 = 5.5
  // materialsCost = 5.5 * 40 = 220
  // labour = 200 per unit × 100 = 20,000
  // base = 220 + 20,000 + 50 = 20,270
  // overhead = 2,027
  // lineCost = 22,297
  assert('wastage scales material qty', nearly(line.materials[0]!.materialQty, 5.5), `got ${line.materials[0]!.materialQty}`);
  assert('materialsCost', nearly(line.materialsCost, 220), `got ${line.materialsCost}`);
  assert('overhead on base (mats+labour+extras)', nearly(line.overheadAmount, 2027), `got ${line.overheadAmount}`);
  assert('lineCost = base + overhead', nearly(line.lineCost, 22297), `got ${line.lineCost}`);
  assert('unitCost = lineCost / qty', nearly(line.unitCost, 222.97), `got ${line.unitCost}`);

  // 22297 * 1.5 = 33445.50, then $334.46 × 100 = 33446 so the unit formula is true.
  assert('50% target markup → sellBeforeDiscount', nearly(line.sellBeforeDiscount, 33446), `got ${line.sellBeforeDiscount}`);
  assert('lineSell with no discount', nearly(line.lineSell, 33446), `got ${line.lineSell}`);
  assert('realized Profit% equals target when no discount', nearly(line.marginPercent, 50), `got ${line.marginPercent}`);
  assert('targetMarkupPercent stored', nearly(line.targetMarkupPercent ?? -1, 50));
  assert(
    'margin on sell companion = 33.33% for 50% markup',
    nearly(line.marginOnSellPercent, 33.33),
    `got ${line.marginOnSellPercent}`,
  );
  notes.push(
    'Overhead % applies to materials + labour + extras (including freight). Delivery fees are marked up by overhead too.',
  );
  notes.push(
    'Labour is a rate per unit, same as cost. The line total is that rate times quantity. Materials scale with quantity too.',
  );
}

section('2. Target markup vs realized Profit% after discount (common TL confusion)');
{
  const line = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: 1,
      labourCost: 0,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: 50, // target markup
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  // cost=100, sellBefore=150, discount=15, sell=135
  // realized profit% = (135-100)/100 = 35%
  // margin on sell = 35/135 ≈ 25.93%
  assert('cost', nearly(line.lineCost, 100));
  assert('sell before discount', nearly(line.sellBeforeDiscount, 150));
  assert('discount amount', nearly(line.discountAmount, 15));
  assert('lineSell after 10% off', nearly(line.lineSell, 135));
  assert('realized Profit% drops to 35% after discount', nearly(line.marginPercent, 35), `got ${line.marginPercent}`);
  assert('targetMarkupPercent stays 50', nearly(line.targetMarkupPercent ?? -1, 50));
  notes.push(
    'UI "Target markup %" is the pricing input. Table "Profit%" is realized AFTER discount. They differ when discount > 0 — that is intentional, not a bug.',
  );
}

section('3. 30% target markup must not drift to ~40% (historical rounding bug)');
{
  const line = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: 10,
      labourCost: 100,
      overheadPercent: 10,
      materials: [
        { materialName: 'A', qtyPerUnit: 0.02, rate: 30, wastagePercent: 0 },
        { materialName: 'B', qtyPerUnit: 0.05, rate: 40, wastagePercent: 5 },
      ],
      extras: [{ label: 'Delivery — V', amount: 75, source: 'freight' }],
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  // Re-price from stored target, not from realized unitSell
  const again = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: 10,
      labourCost: 100,
      overheadPercent: 10,
      materials: [
        { materialName: 'A', qtyPerUnit: 0.02, rate: 30, wastagePercent: 0 },
        { materialName: 'B', qtyPerUnit: 0.05, rate: 40, wastagePercent: 5 },
      ],
      extras: [{ label: 'Delivery — V', amount: 75, source: 'freight' }],
      marginMode: 'margin_percent',
      marginPercent: line.targetMarkupPercent, // simulate reopen with stored target
    },
    opts,
  );
  assert('first pass target stays 30', nearly(line.targetMarkupPercent ?? -1, 30));
  assert('realized Profit% ≈ 30 with no discount', nearly(line.marginPercent, 30, 0.05), `got ${line.marginPercent}`);
  assert('reopen with targetMarkup stays 30', nearly(again.targetMarkupPercent ?? -1, 30));
  assert(
    'reopen sell matches (no 39.97 drift)',
    nearly(again.lineSell, line.lineSell),
    `first=${line.lineSell} again=${again.lineSell}`,
  );
}

section('4. Simple line: unitCost × qty + extras; priced by unit sell');
{
  const line = computeLine(
    {
      kind: 'simple',
      name: 'Design',
      quantity: 3,
      unitCost: 100,
      unitSell: 150,
      extras: [{ label: 'Travel', amount: 25 }],
      marginMode: 'sell',
    },
    opts,
  );
  // cost = 100*3 + 25 = 325
  // sell = 150*3 = 450
  assert('simple lineCost', nearly(line.lineCost, 325), `got ${line.lineCost}`);
  assert('simple lineSell', nearly(line.lineSell, 450), `got ${line.lineSell}`);
  assert('simple Profit%', nearly(line.marginPercent, 38.46), `got ${line.marginPercent}`);
  assert('no overhead on simple', nearly(line.overheadAmount, 0));
}

section('5. Custom line: qty 0 treated as 1 for cost/sell factors');
{
  const line = computeLine(
    {
      kind: 'custom',
      name: 'Misc',
      quantity: 0,
      unitCost: 80,
      unitSell: 100,
      marginMode: 'sell',
    },
    opts,
  );
  assert('custom qty0 → cost uses max(qty,1)', nearly(line.lineCost, 80), `got ${line.lineCost}`);
  assert('custom qty0 → sell uses max(qty,1)', nearly(line.lineSell, 100), `got ${line.lineSell}`);
  notes.push(
    'Custom lines with quantity 0 are priced as quantity 1. Unusual, but coded intentionally.',
  );
}

section('6. Quote totals: subtotal, discount, tax, grand total');
{
  const totals = computeQuoteTotals(
    [
      {
        kind: 'simple',
        name: 'A',
        quantity: 1,
        unitCost: 100,
        unitSell: 200,
        discountType: 'percent',
        discountValue: 10,
        marginMode: 'sell',
      },
      {
        kind: 'simple',
        name: 'B',
        quantity: 1,
        unitCost: 50,
        unitSell: 100,
        marginMode: 'sell',
      },
    ],
    { ...opts, taxPercent: 8 },
  );
  // A: sellBefore=200, disc=20, sell=180
  // B: sellBefore=100, disc=0, sell=100
  // subtotal = sum(sellBefore) = 300  ← BEFORE discount
  // totalDiscount = 20
  // sellAfter = 280
  // tax = 280 * 0.08 = 22.4
  // grand = 302.4
  // totalCost = 150, totalMargin = 130, avgProfit = 130/150 = 86.67%
  assert('subtotal is sum of sell BEFORE discount', nearly(totals.subtotal, 300), `got ${totals.subtotal}`);
  assert('totalDiscount', nearly(totals.totalDiscount, 20));
  assert('tax on amount AFTER discount', nearly(totals.taxAmount, 22.4), `got ${totals.taxAmount}`);
  assert('grandTotal = after-discount sell + tax', nearly(totals.grandTotal, 302.4), `got ${totals.grandTotal}`);
  assert('averageMarginPercent is profit on cost', nearly(totals.averageMarginPercent, 86.67), `got ${totals.averageMarginPercent}`);
  notes.push(
    'Quote "Subtotal" is sum of line sell prices BEFORE line discounts. Tax and grand total use sell AFTER discounts. If TL compares Subtotal − Discount + Tax and gets confused by naming, clarify that Subtotal ≠ post-discount.',
  );
}

section('7. Markup vs margin naming (client helpers match server)');
{
  const cost = 100;
  const sell = 150; // 50% markup, 33.33% margin
  const profit = profitOnCostPercent(cost, sell);
  const margin = marginOnSellPercent(cost, sell);
  const server = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: 50,
    },
    opts,
  );
  assert('client Profit% helper = 50', nearly(profit, 50));
  assert('client Margin% helper ≈ 33.33', nearly(margin, 33.33));
  assert('server marginPercent matches client Profit%', nearly(server.marginPercent, profit));
  assert('server marginOnSellPercent matches client Margin%', nearly(server.marginOnSellPercent, margin));
  notes.push(
    'Field labeled "Target markup %" prices with sell = cost × (1 + %/100). Table shows "Profit%" = same formula on realized sell, plus smaller "Margin %" on sell. A 50% markup is ~33% margin — not an error.',
  );
}

section('8. Low-margin approval flag uses realized Profit% vs minMargin');
{
  const low = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: 10, // below min 20
    },
    opts,
  );
  const ok = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: 25,
    },
    opts,
  );
  assert('below min → lowMargin', low.lowMargin === true);
  assert('above min → not lowMargin', ok.lowMargin === false);
}

section('9. Payload mapping risk: realized margin must not replace target');
{
  // Simulates buggy reopen: send realized marginPercent after discount as the new target
  const priced = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: 50,
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert('realized after discount is 35', nearly(priced.marginPercent, 35));
  assert('stored target remains 50', nearly(priced.targetMarkupPercent ?? -1, 50));

  const ifWronglyRepriced = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: priced.marginPercent, // WRONG: use realized
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert(
    'using realized as target WOULD shrink sell (detectable footgun)',
    ifWronglyRepriced.lineSell < priced.lineSell,
    `correct=${priced.lineSell} wrong=${ifWronglyRepriced.lineSell}`,
  );

  const ifCorrectlyRepriced = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      overheadPercent: 0,
      materials: [{ materialName: 'X', qtyPerUnit: 1, rate: 100 }],
      marginMode: 'margin_percent',
      marginPercent: priced.targetMarkupPercent,
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert(
    'using targetMarkupPercent preserves sell',
    nearly(ifCorrectlyRepriced.lineSell, priced.lineSell),
  );
  notes.push(
    'Client toQuotePayload sends marginPercentInput (target), not realized marginPercent, for material lines. Old quotes without targetMarkupPercent can fall back to realized % on reopen — that can look like “numbers changed by themselves.”',
  );
}

section('10. Quantity scale: materials and labour both follow quantity');
{
  const q1 = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 1,
      labourCost: 100,
      overheadPercent: 0,
      materials: [{ materialName: 'M', qtyPerUnit: 2, rate: 10 }],
      marginMode: 'margin_percent',
      marginPercent: 0,
    },
    opts,
  );
  const q10 = computeLine(
    {
      kind: 'material',
      name: 'X',
      quantity: 10,
      labourCost: 100,
      overheadPercent: 0,
      materials: [{ materialName: 'M', qtyPerUnit: 2, rate: 10 }],
      marginMode: 'margin_percent',
      marginPercent: 0,
    },
    opts,
  );
  // q1: mats=20 + labour 100×1 = 120
  // q10: mats=200 + labour 100×10 = 1,200
  assert('qty1 cost', nearly(q1.lineCost, 120));
  assert('qty10 cost = 10×mats + 10×labour', nearly(q10.lineCost, 1200), `got ${q10.lineCost}`);
  assert('stored labour rate stays per unit', nearly(q10.labourCost, 100) && nearly(q1.labourCost, 100));
}

section('11. Client local estimate vs server (material uses recipe cost, not unitCost×qty)');
{
  // Client saveLineModal uses unitCost*qty as interim; server recomputes from recipe.
  const staleUnitCost = 5; // outdated
  const qty = 100;
  const localGuess = Number((staleUnitCost * qty).toFixed(2)); // 500
  const server = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: qty,
      labourCost: 200,
      overheadPercent: 10,
      materials: [{ materialName: 'G', qtyPerUnit: 0.05, rate: 40, wastagePercent: 0 }],
      marginMode: 'margin_percent',
      marginPercent: 40,
    },
    opts,
  );
  // mats=100*0.05*40=200, labour=200×100=20,000, base=20,200, oh=2,020, cost=22,220
  assert('server recipe cost', nearly(server.lineCost, 22220));
  assert(
    'local unitCost×qty can disagree until preview',
    localGuess !== server.lineCost,
    `local=${localGuess} server=${server.lineCost}`,
  );
  notes.push(
    'Until preview/save returns, the quote table may briefly show a client-side cost guess. Authoritative numbers come from server computeLine.',
  );
}

section('12. Custom-added materials are absolute (not × line qty)');
{
  // TL bug report: Plantation qty 150 SF. Recipe per SF + plants added on the line.
  // Plants are job totals (Boxwood 8, etc.) and must NOT be multiplied by 150.
  const plants = [
    { materialName: 'Boxwood', qtyPerUnit: 8, rate: 22, added: true as const },
    { materialName: 'Lavender', qtyPerUnit: 12, rate: 9, added: true as const },
    { materialName: 'Italian Cypress', qtyPerUnit: 4, rate: 85, added: true as const },
    { materialName: 'Hydrangea', qtyPerUnit: 6, rate: 26, added: true as const },
  ];
  // Recipe rates chosen so 150 SF × 0.01 each = $177 (matches TL expected cost).
  const recipe = [
    { materialName: 'Topsoil', qtyPerUnit: 0.01, rate: 40, wastagePercent: 0 },
    { materialName: 'Compost', qtyPerUnit: 0.01, rate: 38, wastagePercent: 0 },
    { materialName: 'Mulch', qtyPerUnit: 0.01, rate: 40, wastagePercent: 0 },
  ];

  const at150 = computeLine(
    {
      kind: 'material',
      name: 'Plantation – Test',
      quantity: 150,
      unit: 'SF',
      labourCost: 350,
      overheadPercent: 10,
      materials: [...recipe, ...plants],
      extras: [{ label: 'Extra', amount: 40 }],
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );

  const plantRows = at150.materials.filter((m) => m.added);
  const plantCost = plantRows.reduce((sum, m) => sum + (m.cost ?? 0), 0);
  assert('plants stay absolute $780', nearly(plantCost, 780), `got ${plantCost}`);
  assert(
    'Boxwood qty is 8 not 1200',
    nearly(plantRows.find((m) => m.materialName === 'Boxwood')!.materialQty, 8),
  );
  // recipe 177 + plants 780 + labour 350×150 + extra 40 = 53,497; +10% = 58,846.7
  // 30% is 76,500.71, then $510.00 × 150 = 76,500 so the unit formula is true.
  assert('lineCost at 150 SF', nearly(at150.lineCost, 58846.7), `got ${at150.lineCost}`);
  assert('sell at 30% profit', nearly(at150.lineSell, 76500), `got ${at150.lineSell}`);

  const at300 = computeLine(
    {
      kind: 'material',
      name: 'Plantation – Test',
      quantity: 300,
      unit: 'SF',
      labourCost: 350,
      overheadPercent: 10,
      materials: [...recipe, ...plants],
      extras: [{ label: 'Extra', amount: 40 }],
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  const plants300 = at300.materials
    .filter((m) => m.added)
    .reduce((sum, m) => sum + (m.cost ?? 0), 0);
  assert('at 300 SF plants still $780', nearly(plants300, 780), `got ${plants300}`);
  // Recipe and labour double. Plants stay 780. base = 354+780+105,000+40 = 106,174; +10% = 116,791.4
  assert('at 300 SF recipe and labour scale', nearly(at300.lineCost, 116791.4), `got ${at300.lineCost}`);
  notes.push(
    'Custom-added materials (plants) are absolute job quantities. Only recipe qtyPerUnit rows multiply by the service line quantity.',
  );
}

section('13. Sell-mode discount must not double-apply on re-save');
{
  // Custom/simple line: user enters sell $135 with 10% discount → lineSell $121.50.
  // Server persists unitSell as post-discount ($121.50). Re-saving with that unitSell
  // (or sellTotal=lineSell) while keeping discount% applies discount twice → $109.35.
  const first = computeLine(
    {
      kind: 'custom',
      name: 'Extra materials',
      quantity: 1,
      unitCost: 100,
      unitSell: 135,
      sellTotal: 135,
      marginMode: 'sell',
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert('first pass sellBeforeDiscount', nearly(first.sellBeforeDiscount, 135));
  assert('first pass lineSell', nearly(first.lineSell, 121.5));
  assert('first pass stored unitSell is post-discount', nearly(first.unitSell, 121.5));

  const buggyResave = computeLine(
    {
      kind: 'custom',
      name: 'Extra materials',
      quantity: 1,
      unitCost: 100,
      unitSell: first.unitSell, // post-discount — wrong if used as sell input
      sellTotal: first.lineSell, // legacy client bug: sellTotalInput = lineSell
      marginMode: 'sell',
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert(
    'buggy remap WOULD double-discount',
    nearly(buggyResave.lineSell, 109.35),
    `got ${buggyResave.lineSell}`,
  );

  const correctResave = computeLine(
    {
      kind: 'custom',
      name: 'Extra materials',
      quantity: 1,
      unitCost: 100,
      unitSell: first.sellBeforeDiscount / Math.max(first.quantity, 1),
      sellTotal: first.sellBeforeDiscount, // client must send pre-discount sell
      marginMode: 'sell',
      discountType: 'percent',
      discountValue: 10,
    },
    opts,
  );
  assert(
    'resave with sellBeforeDiscount preserves lineSell',
    nearly(correctResave.lineSell, first.lineSell),
    `got ${correctResave.lineSell}`,
  );
  assert(
    'resave preserves sellBeforeDiscount',
    nearly(correctResave.sellBeforeDiscount, 135),
  );
  notes.push(
    'Client must send sellTotal/unitSell as PRE-discount values. Server stores unitSell post-discount; remapping sellTotalInput from lineSell causes 135→121.50→109.35 on each save.',
  );
}

section('14. Multi-line quote sanity (worked example for TL)');
{
  const lines: QuoteLineInput[] = [
    {
      kind: 'material',
      name: 'Paver Patio',
      quantity: 200,
      unit: 'SF',
      labourCost: 500,
      overheadPercent: 10,
      materials: [
        { materialName: 'Base', qtyPerUnit: 0.05, rate: 40, wastagePercent: 10 },
        { materialName: 'Sand', qtyPerUnit: 0.02, rate: 30, wastagePercent: 0 },
      ],
      extras: [{ label: 'Delivery — Yard', amount: 120, source: 'freight' }],
      marginMode: 'margin_percent',
      marginPercent: 40,
      discountType: 'none',
      discountValue: 0,
    },
    {
      kind: 'simple',
      name: 'Design fee',
      quantity: 1,
      unitCost: 300,
      unitSell: 450,
      marginMode: 'sell',
    },
  ];
  const t = computeQuoteTotals(lines, { ...opts, taxPercent: 8.25 });
  const patio = t.lines[0]!;
  // Base qty = 200*0.05*1.1 = 11, cost = 440
  // Sand qty = 200*0.02 = 4, cost = 120
  // mats = 560, labour 500×200 = 100,000, freight 120
  // base = 100,680, OH 10% = 10,068, cost = 110,748
  // 110,748 * 1.4 = 155,047.20, then $775.24 × 200 = 155,048 so the unit formula is true.
  assert('patio materialsCost', nearly(patio.materialsCost, 560), `got ${patio.materialsCost}`);
  assert('patio lineCost', nearly(patio.lineCost, 110748), `got ${patio.lineCost}`);
  assert('patio lineSell @40% markup', nearly(patio.lineSell, 155048), `got ${patio.lineSell}`);
  assert('design sell', nearly(t.lines[1]!.lineSell, 450));
  // subtotal = 155,048 + 450 = 155,498; tax 8.25% = 12,828.59; grand = 168,326.59
  assert('quote subtotal', nearly(t.subtotal, 155498), `got ${t.subtotal}`);
  assert('tax 8.25%', nearly(t.taxAmount, 12828.59), `got ${t.taxAmount}`);
  assert('grand total', nearly(t.grandTotal, 168326.59), `got ${t.grandTotal}`);
}

section('15. Outdoor price bar: cost + labour is the profit base, and sell and profit round-trip');
{
  const fromProfit = computeLine(
    {
      kind: 'simple',
      name: 'Planting',
      quantity: 1,
      unitCost: 3000,
      labourCost: 350,
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  assert('cost + labour total', nearly(fromProfit.lineCost, 3350), `got ${fromProfit.lineCost}`);
  assert('30% profit sets sell to 4355', nearly(fromProfit.sellBeforeDiscount, 4355), `got ${fromProfit.sellBeforeDiscount}`);
  assert('stored driver is profit', fromProfit.marginMode === 'margin_percent');
  assert('target stays 30', nearly(fromProfit.targetMarkupPercent ?? -1, 30));

  const fromSell = computeLine(
    {
      kind: 'simple',
      name: 'Planting',
      quantity: 1,
      unitCost: 3000,
      labourCost: 350,
      marginMode: 'sell',
      sellTotal: 4355,
    },
    opts,
  );
  assert('sell 4355 keeps the total', nearly(fromSell.lineCost, 3350));
  assert('sell 4355 sets profit to 30%', nearly(fromSell.marginPercent, 30), `got ${fromSell.marginPercent}`);
  assert('stored driver is sell', fromSell.marginMode === 'sell');
  assert('sell mode does not store a target', fromSell.targetMarkupPercent === undefined);

  const scaled = computeLine(
    {
      kind: 'simple',
      name: 'Planting',
      quantity: 3,
      unitCost: 100,
      labourCost: 50,
      extras: [{ label: 'Travel', amount: 25 }],
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  // direct 300 + labour 50×3 + travel 25 = 475. 30% is 617.50, then $205.83 × 3 = 617.49 so the unit formula matches.
  assert('labour follows quantity', nearly(scaled.lineCost, 475), `got ${scaled.lineCost}`);
  assert('profit still applies to the full total', nearly(scaled.sellBeforeDiscount, 617.49), `got ${scaled.sellBeforeDiscount}`);
  assert('stored labour rate is still per unit', nearly(scaled.labourCost, 50));

  const loss = computeLine(
    {
      kind: 'simple',
      name: 'Planting',
      quantity: 1,
      unitCost: 100,
      labourCost: 0,
      marginMode: 'margin_percent',
      marginPercent: -25,
    },
    opts,
  );
  assert('negative profit lowers sell', nearly(loss.sellBeforeDiscount, 75), `got ${loss.sellBeforeDiscount}`);
  assert('negative profit is stored', nearly(loss.targetMarkupPercent ?? 0, -25));

  const partnerLine = computeLine(
    {
      kind: 'simple',
      name: 'Pavers',
      unit: 'SF',
      quantity: 4,
      unitCost: 80,
      labourCost: 40,
      partnerId: 'partner-1',
      partnerName: 'North Crew',
      partnerRate: 500,
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  // Partner rate follows quantity: 500×4 + labour 40×4 = 2,160. Sell = 2,160 × 1.3.
  assert('partner charge replaces unit cost', nearly(partnerLine.lineCost, 2160), `got ${partnerLine.lineCost}`);
  assert('partner profit is on that cost', nearly(partnerLine.sellBeforeDiscount, 2808), `got ${partnerLine.sellBeforeDiscount}`);
  assert('service unit cost is kept', nearly(partnerLine.unitCost, 80));

  const scoped = computeLine(
    {
      kind: 'simple',
      name: 'Pool',
      unit: 'JOB',
      quantity: 1,
      unitCost: 1000,
      partnerId: 'partner-1',
      partnerRate: 8000,
      marginMode: 'sell',
      sellTotal: 9000,
      inclusions: ['  Pool shell  ', '', 'Equipment'],
    },
    opts,
  );
  assert(
    'included items are kept and blank rows drop',
    scoped.inclusions.join('|') === 'Pool shell|Equipment',
  );
  assert('included items do not change the subcontractor price', nearly(scoped.lineCost, 8000));

  const partnerMaterial = computeLine(
    {
      kind: 'material',
      name: 'Patio',
      quantity: 2,
      overheadPercent: 10,
      labourCost: 50,
      partnerId: 'partner-2',
      partnerRate: 400,
      marginMode: 'margin_percent',
      marginPercent: 30,
      materials: [{ materialName: 'Stone', qtyPerUnit: 1, rate: 100 }],
    },
    opts,
  );
  // 400×2 + labour 50×2. Recipe and overhead stay off the cost.
  assert(
    'partner charge skips recipe and overhead',
    nearly(partnerMaterial.lineCost, 900),
    `got ${partnerMaterial.lineCost}`,
  );
  assert('partner overhead is zero', nearly(partnerMaterial.overheadAmount, 0));

  const perUnit = computeLine(
    {
      kind: 'simple',
      name: 'Pavers',
      quantity: 4,
      unitCost: 80,
      labourCost: 40,
      partnerId: 'partner-1',
      partnerRate: 10,
      partnerUnit: 'SF',
      marginMode: 'margin_percent',
      marginPercent: 30,
    },
    opts,
  );
  assert('per-unit partner rate follows quantity', nearly(perUnit.lineCost, 200), `got ${perUnit.lineCost}`);

  const lumpPartner = computeLine(
    {
      kind: 'simple',
      name: 'Design',
      unit: 'LS',
      quantity: 4,
      labourCost: 200,
      partnerId: 'partner-3',
      partnerRate: 500,
      partnerUnit: 'SF',
      marginMode: 'margin_percent',
      marginPercent: 0,
    },
    opts,
  );
  assert('lump unit quantity stays 1', lumpPartner.quantity === 1, `got ${lumpPartner.quantity}`);
  assert('lump line cost is the partner rate plus labour', nearly(lumpPartner.lineCost, 700), `got ${lumpPartner.lineCost}`);

  const partnerUnitIgnored = computeLine(
    {
      kind: 'simple',
      name: 'Pavers',
      unit: 'SF',
      quantity: 4,
      labourCost: 0,
      partnerId: 'partner-4',
      partnerRate: 10,
      partnerUnit: 'LS',
      marginMode: 'margin_percent',
      marginPercent: 0,
    },
    opts,
  );
  assert(
    'line unit decides the quantity, not the partner unit',
    nearly(partnerUnitIgnored.lineCost, 40),
    `got ${partnerUnitIgnored.lineCost}`,
  );

  notes.push(
    'Measured lines price cost, labour, and the partner rate per unit. LS and JOB lines keep quantity at 1, so those amounts are the whole line. Profit % is on the full cost.',
  );
}

section('9. Rounded pieces add up, and a half quantity still scales');
{
  const mulch = computeLine(
    {
      kind: 'material',
      name: 'Mulch',
      quantity: 10,
      unit: 'SF',
      labourCost: 0,
      overheadPercent: 10,
      marginMode: 'margin_percent',
      marginPercent: 40,
      materials: [
        { materialName: 'Bark', qtyPerUnit: 0.01, materialUnit: 'CY', wastagePercent: 10, rate: 48 },
        { materialName: 'Mini bark', qtyPerUnit: 0.004, materialUnit: 'CY', wastagePercent: 8, rate: 64 },
      ],
    },
    opts,
  );
  assert('each material is rounded before the sum', nearly(mulch.materialsCost, 8.04), `got ${mulch.materialsCost}`);
  assert('overhead is 10% of the rounded materials', nearly(mulch.overheadAmount, 0.8), `got ${mulch.overheadAmount}`);
  assert('line total is the rounded pieces added', nearly(mulch.lineCost, 8.84), `got ${mulch.lineCost}`);
  assert(
    'profit sell matches the unit times quantity',
    nearly(mulch.sellBeforeDiscount, 12.4),
    `got ${mulch.sellBeforeDiscount}`,
  );

  const half = computeLine(
    {
      kind: 'material',
      name: 'Mulch',
      quantity: 0.5,
      unit: 'SF',
      labourCost: 0,
      overheadPercent: 10,
      marginMode: 'margin_percent',
      marginPercent: 40,
      materials: [{ materialName: 'Bark', qtyPerUnit: 1, materialUnit: 'CY', wastagePercent: 0, rate: 0.8 }],
    },
    opts,
  );
  assert('half a unit scales the material cost', nearly(half.lineCost, 0.44), `got ${half.lineCost}`);
  assert('half a unit scales the sell', nearly(half.sellBeforeDiscount, 0.62), `got ${half.sellBeforeDiscount}`);
  assert('half a unit sell divides back to the rate', nearly(half.unitSell, 1.24), `got ${half.unitSell}`);
}

section('10. Quote line units and a partner rate typed on the quote');
{
  const everyUnit = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB'];
  assert(
    'a recipe line keeps its unit and can become a lump',
    JSON.stringify(quoteLineUnitChoices({ workType: 'outdoor', kind: 'material', serviceUnit: 'SF' })) ===
      JSON.stringify(['SF', 'LS', 'JOB']),
  );
  assert(
    'a job recipe keeps JOB and can become LS',
    JSON.stringify(quoteLineUnitChoices({ workType: 'outdoor', kind: 'material', serviceUnit: 'JOB' })) ===
      JSON.stringify(['JOB', 'LS']),
  );
  assert(
    'a catalog price with no recipe can use every unit',
    JSON.stringify(quoteLineUnitChoices({ workType: 'outdoor', kind: 'simple', serviceUnit: 'SF' })) ===
      JSON.stringify(everyUnit),
  );
  assert(
    'a lump catalog price can move back to a measured unit',
    JSON.stringify(quoteLineUnitChoices({ workType: 'outdoor', kind: 'simple', serviceUnit: 'JOB' })) ===
      JSON.stringify(everyUnit),
  );
  assert(
    'a custom line can use every unit',
    JSON.stringify(quoteLineUnitChoices({ workType: 'outdoor', kind: 'custom' })) === JSON.stringify(everyUnit),
  );
  assert(
    'construction has no unit choice',
    quoteLineUnitChoices({ workType: 'construction', kind: 'custom' }) === null,
  );
  assert(
    'inspection has no unit choice',
    quoteLineUnitChoices({ workType: 'inspection', kind: 'simple', serviceUnit: 'LS' }) === null,
  );
  assert(
    'a paver line cannot switch from SF to LF',
    quoteLineUnitError('outdoor', { kind: 'material', unit: 'LF', quantity: 10 }, 'SF') !== null,
  );
  assert(
    'LS drops a measured recipe',
    quoteLineUnitError('outdoor', { kind: 'material', unit: 'LS', quantity: 1 }, 'SF') !== null,
  );
  assert(
    'a job recipe stays on JOB',
    quoteLineUnitError('outdoor', { kind: 'material', unit: 'JOB', quantity: 1 }, 'JOB') === null,
  );
  assert(
    'LS is not a job recipe',
    quoteLineUnitError('outdoor', { kind: 'material', unit: 'LS', quantity: 1 }, 'JOB') !== null,
  );
  assert(
    'a price with no recipe can leave SF for LF',
    quoteLineUnitError('outdoor', { kind: 'simple', unit: 'LF', quantity: 10 }, 'SF') === null,
  );
  assert(
    'a lump price can become SF once the recipe is gone',
    quoteLineUnitError('outdoor', { kind: 'simple', unit: 'SF', quantity: 1 }, 'JOB') === null,
  );
  assert(
    'LS is allowed once the recipe is gone',
    quoteLineUnitError('outdoor', { kind: 'simple', unit: 'LS', quantity: 1 }, 'SF') === null,
  );
  const edited = computeLine(
    {
      kind: 'simple',
      name: 'Pavers',
      unit: 'SF',
      quantity: 2,
      unitCost: 80,
      partnerId: 'partner-1',
      partnerRate: 12.5,
      marginMode: 'margin_percent',
      marginPercent: 0,
    },
    opts,
  );
  assert('the quote uses the typed partner rate', nearly(edited.lineCost, 25), `got ${edited.lineCost}`);
  assert('the typed rate does not replace the service cost', nearly(edited.unitCost, 80));
}

// Summary
console.log('\n==============================');
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('\nFailures:');
  for (const f of failures) console.log(`  - ${f}`);
}
console.log('\nClarification notes for team lead:');
for (const n of notes) console.log(`  • ${n}`);
console.log('==============================\n');

if (failed > 0) process.exit(1);
