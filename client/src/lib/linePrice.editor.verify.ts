/**
 * Outdoor cost and sell boxes show a rate on measured lines.
 * Run: npx tsx src/lib/linePrice.editor.verify.ts
 */
import { outdoorEditorAmounts, quoteLineAmounts, summarizeQuoteLines, type PriceLine } from './linePrice.ts'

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

function price(overrides: Partial<PriceLine> & Pick<PriceLine, 'kind' | 'unit' | 'quantity'>) {
  const line: PriceLine = {
    unitCost: 0,
    unitSell: 0,
    labourCost: 0,
    overheadPercent: 0,
    materials: [],
    extras: [],
    discountType: 'none',
    discountValue: 0,
    ...overrides,
  }
  const amounts = quoteLineAmounts(line)
  return { amounts, editor: outdoorEditorAmounts(line, amounts) }
}

console.log('\n=== outdoor editor rates ===')

{
  const { amounts, editor } = price({
    kind: 'simple',
    unit: 'SF',
    quantity: 100,
    unitCost: 24.22,
    unitSell: 3.75,
    labourCost: 0.2,
    marginMode: 'sell',
    sellTotalInput: 375,
  })
  assert('measured cost box is the unit cost', nearly(editor.cost, 24.22))
  assert('measured cost formula uses quantity', editor.showCostFormula && editor.costQuantity === 100)
  assert('extended cost is unit times quantity', nearly(amounts.directCost, 2422))
  assert('measured sell box is the unit sell', nearly(editor.sell, 3.75))
  assert('measured sell formula uses quantity', editor.showSellFormula && editor.sellQuantity === 100)
  assert('extended sell stays the line sell', nearly(amounts.sellBefore, 375))
  assert('labour stays a rate', nearly(amounts.labourCost, 0.2) && nearly(amounts.labourTotal, 20))
  assert('line total adds extended cost and labour', nearly(amounts.lineCost, 2442))
}

{
  const { amounts, editor } = price({
    kind: 'simple',
    unit: 'LS',
    quantity: 4,
    unitCost: 4500,
    unitSell: 7500,
    labourCost: 200,
    marginMode: 'sell',
    sellTotalInput: 7500,
  })
  assert('lump cost is the whole amount', nearly(editor.cost, 4500) && !editor.showCostFormula)
  assert('lump sell is the whole amount', nearly(editor.sell, 7500) && !editor.showSellFormula)
  assert('lump quantity is forced to 1', amounts.qtyFactor === 1 && nearly(amounts.lineCost, 4700))
}

{
  const { amounts, editor } = price({
    kind: 'material',
    unit: 'SF',
    quantity: 100,
    unitCost: 0,
    unitSell: 5.29,
    labourCost: 0,
    marginMode: 'sell',
    sellTotalInput: 529,
    materials: [
      { materialName: 'Turf', qtyPerUnit: 1, rate: 3.78, wastagePercent: 0 },
    ],
  })
  assert('recipe cost box stays the extended total', nearly(editor.cost, 378) && !editor.showCostFormula)
  assert('recipe sell box is per unit', nearly(editor.sell, 5.29) && editor.showSellFormula)
  assert('recipe line cost is the materials', nearly(amounts.directCost, 378))
}

{
  const { amounts, editor } = price({
    kind: 'simple',
    unit: 'SF',
    quantity: 100,
    unitCost: 10,
    unitSell: 20,
    labourCost: 0,
    partnerId: 'p1',
    partnerRate: 22.5,
    marginMode: 'margin_percent',
    marginPercentInput: 0,
  })
  assert('partner cost box is the rate', nearly(editor.cost, 22.5) && editor.showCostFormula)
  assert('partner extended cost multiplies the rate', nearly(amounts.directCost, 2250))
  assert('stored unit cost is not what the partner box shows', editor.cost !== 10)
}

{
  const { amounts, editor } = price({
    kind: 'material',
    unit: 'SF',
    quantity: 10,
    overheadPercent: 10,
    marginMode: 'margin_percent',
    marginPercentInput: 40,
    materials: [
      { materialName: 'Bark', qtyPerUnit: 0.01, rate: 48, wastagePercent: 10 },
      { materialName: 'Mini bark', qtyPerUnit: 0.004, rate: 64, wastagePercent: 8 },
    ],
  })
  assert('recipe pieces round before they add', nearly(amounts.materialsCost, 8.04))
  assert('overhead is ten percent of those cents', nearly(amounts.overheadAmount, 0.8))
  assert('line total is the sum of the cents', nearly(amounts.lineCost, 8.84))
  assert('sell formula matches the charged sell', nearly(editor.sell, 1.24) && nearly(amounts.sellBefore, 12.4))
}

{
  const { amounts, editor } = price({
    kind: 'material',
    unit: 'SF',
    quantity: 0.5,
    overheadPercent: 10,
    marginMode: 'margin_percent',
    marginPercentInput: 40,
    materials: [{ materialName: 'Bark', qtyPerUnit: 1, rate: 0.8, wastagePercent: 0 }],
  })
  assert('a half unit still has a sell formula', editor.showSellFormula && editor.sellQuantity === 0.5)
  assert('a half unit sell is the rate', nearly(editor.sell, 1.24) && nearly(amounts.sellBefore, 0.62))
}

{
  const { amounts } = price({
    kind: 'simple',
    unit: 'SF',
    quantity: 100,
    unitCost: 10,
    labourCost: 0,
    marginMode: 'sell',
    sellTotalInput: 0,
  })
  assert('zero labour has no amount to multiply', amounts.labourCost === 0 && amounts.labourTotal === 0)
}

{
  const base = {
    labourCost: 0,
    overheadPercent: 0,
    materials: [],
    extras: [],
  }
  const summary = summarizeQuoteLines(
    [
      {
        ...base,
        kind: 'simple',
        unit: 'EA',
        quantity: 1,
        unitCost: 100,
        unitSell: 200,
        discountType: 'none',
        discountValue: 0,
        marginMode: 'sell',
        sellTotalInput: 200,
      },
      {
        ...base,
        kind: 'simple',
        unit: 'EA',
        quantity: 1,
        unitCost: 50,
        unitSell: 100,
        discountType: 'percent',
        discountValue: 10,
        marginMode: 'sell',
        sellTotalInput: 100,
      },
    ],
    8,
  )
  assert('subtotal is the sell before discount', nearly(summary.subtotal, 300))
  assert('discount is taken off the sell', nearly(summary.totalDiscount, 10))
  assert('tax is on the discounted sell', nearly(summary.taxAmount, 23.2))
  assert('grand total adds tax', nearly(summary.grandTotal, 313.2))
  assert('profit percent is on cost', nearly(summary.averageMarginPercent, 93.33))
  assert('an empty quote total is zero', summarizeQuoteLines([], 8).grandTotal === 0)
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) throw new Error(`${failed} failed`)
