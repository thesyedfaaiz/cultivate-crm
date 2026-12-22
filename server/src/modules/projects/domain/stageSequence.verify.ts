/**
 * Run: npx tsx src/modules/projects/domain/stageSequence.verify.ts
 */
import {
  applyStageSortSequence,
  orderHasDoneBeforeNotStarted,
  sequenceAfterReposition,
  sequenceFromExplicitOrder,
  sortedStageIds,
  stageInsertAfterValue,
} from './stageSequence.js';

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

const A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const C = 'cccccccccccccccccccccccc';

{
  console.log('\n=== sort order ===');
  const ids = sortedStageIds([
    { _id: B, sortOrder: 1 },
    { _id: A, sortOrder: 0 },
    { _id: C, sortOrder: 2 },
  ]);
  assert('sorted ids', ids.join(',') === `${A},${B},${C}`);
}

{
  console.log('\n=== reposition ===');
  const base = [A, B, C];
  assert('move to start', sequenceAfterReposition(base, C, 'start').join(',') === `${C},${A},${B}`);
  assert('move to end', sequenceAfterReposition(base, A, 'end').join(',') === `${B},${C},${A}`);
  assert(
    'move after B',
    sequenceAfterReposition(base, A, B).join(',') === `${B},${A},${C}`,
  );
}

{
  console.log('\n=== insert-after value ===');
  const stages = [
    { _id: A, sortOrder: 0, status: 'done' },
    { _id: B, sortOrder: 1, status: 'not_started' },
    { _id: C, sortOrder: 2, status: 'not_started' },
  ];
  assert('first is start', stageInsertAfterValue(stages, A) === 'start');
  assert('middle follows prev', stageInsertAfterValue(stages, B) === A);
  assert('last is end', stageInsertAfterValue(stages, C) === 'end');
}

{
  console.log('\n=== explicit reorder ===');
  const seq = sequenceFromExplicitOrder([A, B, C], [C, A, B]);
  assert('explicit order', seq.join(',') === `${C},${A},${B}`);
}

{
  console.log('\n=== apply sortOrder indices ===');
  const stages = [{ _id: A, sortOrder: 9 }, { _id: B, sortOrder: 0 }];
  applyStageSortSequence(stages, [B, A]);
  assert('indices', stages.find((s) => String(s._id) === B)!.sortOrder === 0);
  assert('indices 2', stages.find((s) => String(s._id) === A)!.sortOrder === 1);
}

{
  console.log('\n=== done before not_started ===');
  assert(
    'detects odd order',
    orderHasDoneBeforeNotStarted([
      { _id: A, status: 'done' },
      { _id: B, status: 'not_started' },
    ]),
  );
  assert(
    'ok order',
    !orderHasDoneBeforeNotStarted([
      { _id: A, status: 'not_started' },
      { _id: B, status: 'done' },
    ]),
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);