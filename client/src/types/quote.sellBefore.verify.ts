/**
 * Regression checks for sell-before-discount helpers / toQuotePayload.
 * Run: npx tsx src/types/quote.sellBefore.verify.ts
 */
import {
  sellTotalBeforeDiscount,
  toQuotePayload,
  unitSellBeforeDiscount,
  type QuoteLine,
} from './quote.ts'

let passed = 0
let failed = 0

function assert(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed += 1
    console.log(`  PASS  ${name}`)
  } else {
    failed += 1
    console.log(`  FAIL  ${detail ? `${name} — ${detail}` : name}`)
  }
}

function nearly(a: number, b: number, eps = 0.011) {
  return Math.abs(a - b) <= eps
}

console.log('\n=== sellTotalBeforeDiscount / toQuotePayload ===')

{
  // Fresh builder line after modal save (pre-discount fields set correctly)
  const line: QuoteLine = {
    kind: 'custom',
    name: 'Extra materials',
    unit: 'LS',
    quantity: 1,
    unitCost: 100,
    unitSell: 135,
    materials: [],
    materialsCost: 0,
    labourCost: 0,
    extras: [],
    extrasTotal: 0,
    overheadPercent: 0,
    overheadAmount: 0,
    lineCost: 100,
    discountType: 'percent',
    discountValue: 10,
    discountAmount: 13.5,
    sellBeforeDiscount: 135,
    lineSell: 121.5,
    marginAmount: 21.5,
    marginPercent: 21.5,
    lowMargin: false,
    marginMode: 'sell',
    sellTotalInput: 135,
  }
  assert('helper prefers sellTotalInput', nearly(sellTotalBeforeDiscount(line), 135))
  assert('unit helper', nearly(unitSellBeforeDiscount(line), 135))

  const payload = toQuotePayload({
    clientId: 'c1',
    locationId: 'l1',
    title: 'T',
    workType: 'outdoor',
    projectTypes: [],
    taxPercent: 0,
    lines: [line],
  })
  const sent = payload.lines[0] as { sellTotal?: number; unitSell?: number; discountValue?: number }
  assert('payload sellTotal is pre-discount', nearly(sent.sellTotal ?? -1, 135))
  assert('payload unitSell is pre-discount', nearly(sent.unitSell ?? -1, 135))
  assert('payload keeps discount', nearly(sent.discountValue ?? -1, 10))
}

{
  // Legacy bug: sellTotalInput remapped from post-discount lineSell
  const buggy: QuoteLine = {
    kind: 'custom',
    name: 'Extra materials',
    unit: 'LS',
    quantity: 1,
    unitCost: 100,
    unitSell: 121.5,
    materials: [],
    materialsCost: 0,
    labourCost: 0,
    extras: [],
    extrasTotal: 0,
    overheadPercent: 0,
    overheadAmount: 0,
    lineCost: 100,
    discountType: 'percent',
    discountValue: 10,
    discountAmount: 13.5,
    sellBeforeDiscount: 135,
    lineSell: 121.5,
    marginAmount: 21.5,
    marginPercent: 21.5,
    lowMargin: false,
    marginMode: 'sell',
    sellTotalInput: 121.5,
  }
  assert(
    'guard recovers sellBeforeDiscount when sellTotalInput≈lineSell',
    nearly(sellTotalBeforeDiscount(buggy), 135),
    `got ${sellTotalBeforeDiscount(buggy)}`,
  )

  const payload = toQuotePayload({
    clientId: 'c1',
    locationId: 'l1',
    title: 'T',
    workType: 'outdoor',
    projectTypes: [],
    taxPercent: 0,
    lines: [buggy],
  })
  const sent = payload.lines[0] as { sellTotal?: number }
  assert(
    'payload recovers pre-discount from buggy remap',
    nearly(sent.sellTotal ?? -1, 135),
    `got ${sent.sellTotal}`,
  )
}

{
  // API line without sellTotalInput — use sellBeforeDiscount, not post-discount unitSell
  const fromApi: QuoteLine = {
    kind: 'simple',
    name: 'Design',
    unit: 'EA',
    quantity: 1,
    unitCost: 100,
    unitSell: 121.5,
    materials: [],
    materialsCost: 0,
    labourCost: 0,
    extras: [],
    extrasTotal: 0,
    overheadPercent: 0,
    overheadAmount: 0,
    lineCost: 100,
    discountType: 'percent',
    discountValue: 10,
    discountAmount: 13.5,
    sellBeforeDiscount: 135,
    lineSell: 121.5,
    marginAmount: 21.5,
    marginPercent: 21.5,
    lowMargin: false,
    marginMode: 'sell',
  }
  assert(
    'API line uses sellBeforeDiscount',
    nearly(sellTotalBeforeDiscount(fromApi), 135),
    `got ${sellTotalBeforeDiscount(fromApi)}`,
  )
  assert('API unit sell pre-discount', nearly(unitSellBeforeDiscount(fromApi), 135))
}

{
  // emptyQuoteLine merge leaves sellTotalInput=0; prefer stored sellBeforeDiscount
  const merged = sellTotalBeforeDiscount({
    quantity: 1,
    unitSell: 121.5,
    lineSell: 121.5,
    sellBeforeDiscount: 135,
    sellTotalInput: 0,
    discountType: 'percent',
    discountValue: 10,
    discountAmount: 13.5,
  })
  assert('empty sellTotalInput=0 does not clobber sellBeforeDiscount', nearly(merged, 135))
}

console.log(`\nResults: ${passed} passed, ${failed} failed\n`)
if (failed > 0) {
  throw new Error(`${failed} sell-before-discount checks failed`)
}
