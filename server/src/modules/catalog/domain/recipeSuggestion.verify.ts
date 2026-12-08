/**
 * Checks that a model recipe answer is safe to show on the service form.
 * Run: npx tsx src/modules/catalog/domain/recipeSuggestion.verify.ts
 */
import { acceptRecipeQuantities, MAX_QTY_PER_UNIT } from './recipeSuggestion.js';

let passed = 0;
let failed = 0;
const failures: string[] = [];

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

const requested = ['sand', 'paver'];

const accepted = acceptRecipeQuantities(requested, [
  { materialId: 'paver', qtyPerUnit: 1, wastagePercent: 10 },
  { materialId: 'sand', qtyPerUnit: 0.0016749, wastagePercent: 10.256 },
]);
assert('accepts a quantity for every selected material', accepted.ok);
assert(
  'keeps the selected order',
  accepted.ok && accepted.quantities.map((row) => row.materialId).join(',') === 'sand,paver',
);
assert(
  'rounds to 6 decimal places',
  accepted.ok && accepted.quantities[0]?.qtyPerUnit === 0.001675,
  accepted.ok ? String(accepted.quantities[0]?.qtyPerUnit) : accepted.reason,
);
assert(
  'rounds wastage to 2 decimal places',
  accepted.ok && accepted.quantities[0]?.wastagePercent === 10.26,
  accepted.ok ? String(accepted.quantities[0]?.wastagePercent) : accepted.reason,
);

const zero = acceptRecipeQuantities(['base'], [{ materialId: 'base', qtyPerUnit: 0, wastagePercent: 0 }]);
assert('allows zero', zero.ok && zero.quantities[0]?.qtyPerUnit === 0 && zero.quantities[0]?.wastagePercent === 0);

const cap = acceptRecipeQuantities(['base'], [
  { materialId: 'base', qtyPerUnit: MAX_QTY_PER_UNIT, wastagePercent: 100 },
]);
assert(
  'allows the quantity cap',
  cap.ok && cap.quantities[0]?.qtyPerUnit === MAX_QTY_PER_UNIT && cap.quantities[0]?.wastagePercent === 100,
);

const over = acceptRecipeQuantities(['base'], [
  { materialId: 'base', qtyPerUnit: MAX_QTY_PER_UNIT + 0.1, wastagePercent: 10 },
]);
assert('rejects a quantity above the cap', !over.ok);

const negative = acceptRecipeQuantities(['base'], [{ materialId: 'base', qtyPerUnit: -1, wastagePercent: 10 }]);
assert('rejects a negative quantity', !negative.ok);

const nan = acceptRecipeQuantities(['base'], [
  { materialId: 'base', qtyPerUnit: Number.NaN, wastagePercent: 10 },
]);
assert('rejects a quantity that is not a number', !nan.ok);

const highWastage = acceptRecipeQuantities(['base'], [
  { materialId: 'base', qtyPerUnit: 1, wastagePercent: 100.1 },
]);
assert('rejects wastage above 100', !highWastage.ok);

const negativeWastage = acceptRecipeQuantities(['base'], [
  { materialId: 'base', qtyPerUnit: 1, wastagePercent: -1 },
]);
assert('rejects negative wastage', !negativeWastage.ok);

const extra = acceptRecipeQuantities(requested, [
  { materialId: 'sand', qtyPerUnit: 1, wastagePercent: 10 },
  { materialId: 'paver', qtyPerUnit: 1, wastagePercent: 10 },
  { materialId: 'stake', qtyPerUnit: 1, wastagePercent: 0 },
]);
assert('rejects a material that was not selected', !extra.ok);

const missing = acceptRecipeQuantities(requested, [{ materialId: 'sand', qtyPerUnit: 1, wastagePercent: 10 }]);
assert('rejects a missing material', !missing.ok);

const repeated = acceptRecipeQuantities(['sand'], [
  { materialId: 'sand', qtyPerUnit: 1, wastagePercent: 10 },
  { materialId: 'sand', qtyPerUnit: 2, wastagePercent: 5 },
]);
assert('rejects a repeated material', !repeated.ok);

const duplicateRequest = acceptRecipeQuantities(['sand', 'sand'], [
  { materialId: 'sand', qtyPerUnit: 1, wastagePercent: 10 },
]);
assert('rejects a duplicated selection', !duplicateRequest.ok);

const empty = acceptRecipeQuantities([], []);
assert('rejects an empty selection', !empty.ok);

console.log('\n==============================');
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('\nFailures:');
  for (const failure of failures) console.log(`  - ${failure}`);
}
console.log('==============================\n');

if (failed > 0) process.exit(1);
