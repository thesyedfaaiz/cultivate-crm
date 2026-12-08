/**
 * Checks that a model quote answer cannot add services outside the catalog.
 * Run: npx tsx src/modules/quotes/domain/quoteScope.verify.ts
 */
import { acceptQuoteScope, MAX_LINE_QUANTITY, MAX_SCOPE_MATCHES } from './quoteScope.js';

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

const catalog = [
  { serviceId: 'paver', unit: 'SF' },
  { serviceId: 'startup', unit: 'EA' },
  { serviceId: 'design', unit: 'LS' },
];

const accepted = acceptQuoteScope({
  catalog,
  excludeServiceIds: ['startup'],
  matches: [
    { serviceId: 'missing', quantity: 10 },
    { serviceId: 'paver', quantity: 400.126789 },
    { serviceId: 'startup', quantity: 2 },
    { serviceId: 'paver', quantity: 10 },
    { serviceId: 'design', quantity: 3 },
  ],
  unmatched: ['  custom fountain  ', '', 'Custom fountain', 'a'.repeat(200)],
});

assert('drops an unknown service', accepted.services.every((row) => row.serviceId !== 'missing'));
assert('drops a service already on the quote', accepted.services.every((row) => row.serviceId !== 'startup'));
assert('keeps the first copy of a service', accepted.services.filter((row) => row.serviceId === 'paver').length === 1);
assert(
  'rounds a measured quantity to 4 decimals',
  accepted.services.find((row) => row.serviceId === 'paver')?.quantity === 400.1268,
);
assert(
  'ignores a quantity on a lump-sum service',
  accepted.services.find((row) => row.serviceId === 'design')?.quantity === null,
);
assert('trims and dedupes unmatched phrases', accepted.unmatched[0] === 'custom fountain');
assert('caps a long unmatched phrase', (accepted.unmatched[1]?.length ?? 0) === 160);

const unset = acceptQuoteScope({
  catalog,
  excludeServiceIds: [],
  matches: [
    { serviceId: 'paver', quantity: 0 },
    { serviceId: 'startup', quantity: -4 },
  ],
  unmatched: [],
});
assert('treats zero as no stated quantity', unset.services[0]?.quantity === null);
assert('treats a negative quantity as unset', unset.services[1]?.quantity === null);

const huge = acceptQuoteScope({
  catalog,
  excludeServiceIds: [],
  matches: [{ serviceId: 'paver', quantity: MAX_LINE_QUANTITY + 1 }],
  unmatched: [],
});
assert('rejects a quantity above the cap', huge.services[0]?.quantity === null);

const many = acceptQuoteScope({
  catalog: Array.from({ length: 20 }, (_, index) => ({ serviceId: `s${index}`, unit: 'SF' })),
  excludeServiceIds: [],
  matches: Array.from({ length: 20 }, (_, index) => ({ serviceId: `s${index}`, quantity: 1 })),
  unmatched: Array.from({ length: 20 }, (_, index) => `phrase ${index}`),
});
assert('caps the number of services', many.services.length === MAX_SCOPE_MATCHES);
assert('caps unmatched phrases', many.unmatched.length === 8);

console.log('\n==============================');
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log('\nFailures:');
  for (const failure of failures) console.log(`  - ${failure}`);
}
console.log('==============================\n');

if (failed > 0) process.exit(1);
