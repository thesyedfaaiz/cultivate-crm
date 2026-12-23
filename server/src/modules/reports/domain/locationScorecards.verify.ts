/**
 * Run: npx tsx src/modules/reports/domain/locationScorecards.verify.ts
 */
import {
  addFinancialTotals,
  addOperationalCounts,
  emptyFinancialTotals,
  emptyOperationalCounts,
  outstandingByLocation,
  projectHealthBucket,
  toCents,
} from './locationScorecards.js';
import { recurringRevenueByLocation } from './recurringRevenueByLocation.js';
import { openEconomicsByLocation } from './openProjectEconomics.js';

let passed = 0;
let failed = 0;

function assert(name: string, condition: boolean, detail?: string) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${detail ? `${name} — ${detail}` : name}`);
  }
}

{
  console.log('\n=== projectHealthBucket ===');
  assert('on_track default', projectHealthBucket({ status: 'active', scheduleStatus: 'on_track' }) === 'on_track');
  assert(
    'attention for at_risk schedule',
    projectHealthBucket({ status: 'active', scheduleStatus: 'at_risk' }) === 'attention',
  );
  assert(
    'at_risk when delayed',
    projectHealthBucket({ status: 'active', scheduleStatus: 'delayed' }) === 'at_risk',
  );
  assert(
    'at_risk when on_hold',
    projectHealthBucket({ status: 'on_hold', scheduleStatus: 'on_track' }) === 'at_risk',
  );
}

{
  console.log('\n=== outstandingByLocation ===');
  const locA = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const locB = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const contracts = [
    { _id: 'c1', locationId: locA, currentValue: 1000 },
    { _id: 'c2', locationId: locA, currentValue: 500 },
    { _id: 'c3', locationId: locB, currentValue: 200 },
  ];
  const received = new Map<string, number>([
    ['c1', toCents(400)],
    ['c2', toCents(500)],
    ['c3', toCents(250)],
  ]);
  const balances = outstandingByLocation(contracts, received);
  assert('branch A outstanding', balances.get(locA) === 600);
  assert('overpaid contract omits branch', (balances.get(locB) ?? 0) === 0);
}

{
  console.log('\n=== totals reducers ===');
  const operational = emptyOperationalCounts();
  addOperationalCounts(operational, { activeProjects: 2, onTrack: 1, attention: 1, atRisk: 0 });
  addOperationalCounts(operational, { activeProjects: 1, onTrack: 0, attention: 0, atRisk: 1 });
  assert('activeProjects sum', operational.activeProjects === 3);
  assert('atRisk sum', operational.atRisk === 1);

  const financial = emptyFinancialTotals();
  addFinancialTotals(financial, {
    contractValue: 100,
    received: 40,
    outstanding: 60,
    openRevenue: 90,
    expectedProfit: 30,
    monthlyRecurringRevenue: 200,
  });
  addFinancialTotals(financial, {
    contractValue: 50,
    received: 50,
    outstanding: 0,
    openRevenue: 10,
    expectedProfit: 5,
    monthlyRecurringRevenue: 50,
  });
  assert('contractValue sum', financial.contractValue === 150);
  assert('expectedProfit sum', financial.expectedProfit === 35);
  assert('mrr sum', financial.monthlyRecurringRevenue === 250);
}

{
  console.log('\n=== recurringRevenueByLocation ===');
  const loc = 'dddddddddddddddddddddddd';
  const mrr = recurringRevenueByLocation([
    { locationId: loc, recurringBilling: { enabled: true, amount: 150 } },
    { locationId: loc, recurringBilling: { enabled: true, amount: 50 } },
    { locationId: loc, recurringBilling: { enabled: false, amount: 999 } },
    { locationId: loc, recurringBilling: { enabled: true, amount: 0 } },
  ]);
  assert('sums enabled amounts', mrr.get(loc) === 200);
}

{
  console.log('\n=== openEconomicsByLocation ===');
  const loc = 'cccccccccccccccccccccccc';
  const map = openEconomicsByLocation([
    {
      locationId: loc,
      status: 'active',
      services: [{ cost: 100, stages: [{ status: 'in_progress' }] }],
      quoteId: { subtotal: 200, totalDiscount: 0, totalCost: 100, totalMargin: 100 },
    },
    {
      locationId: loc,
      status: 'done',
      services: [{ cost: 50 }],
      quoteId: { subtotal: 80, totalCost: 50 },
    },
  ]);
  const row = map.get(loc);
  assert('skips done project', row?.openRevenue === 200);
  assert('expected profit', row?.expectedProfit === 100);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);