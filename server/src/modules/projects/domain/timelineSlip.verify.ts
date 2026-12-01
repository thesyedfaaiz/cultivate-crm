/**
 * Run: npx tsx src/modules/projects/domain/timelineSlip.verify.ts
 */
import { addDays, applyTimelineSlip, dayKey, type TimelineProject } from './timelineSlip.js';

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

const today = new Date(Date.UTC(2026, 2, 10)); // 2026-03-10

{
  console.log('\n=== Late stage shifts later dates ===');
  const project: TimelineProject = {
    status: 'active',
    targetCompletionDate: new Date(Date.UTC(2026, 2, 20)),
    plannedTargetCompletionDate: new Date(Date.UTC(2026, 2, 20)),
    services: [
      {
        sortOrder: 0,
        stages: [
          {
            status: 'in_progress',
            sortOrder: 0,
            dueDate: new Date(Date.UTC(2026, 2, 5)),
            plannedDueDate: new Date(Date.UTC(2026, 2, 5)),
          },
          {
            status: 'not_started',
            sortOrder: 1,
            dueDate: new Date(Date.UTC(2026, 2, 12)),
            plannedDueDate: new Date(Date.UTC(2026, 2, 12)),
          },
          {
            status: 'not_started',
            sortOrder: 2,
            dueDate: new Date(Date.UTC(2026, 2, 18)),
            plannedDueDate: new Date(Date.UTC(2026, 2, 18)),
          },
        ],
      },
    ],
  };

  const first = applyTimelineSlip(project, today);
  assert('slip days = 5', first.slipDays === 5, `got ${first.slipDays}`);
  assert('status delayed', first.scheduleStatus === 'delayed');
  assert(
    'first stage due = today',
    dayKey(project.services[0]!.stages[0]!.dueDate!) === '2026-03-10',
  );
  assert(
    'second stage +5',
    dayKey(project.services[0]!.stages[1]!.dueDate!) === '2026-03-17',
  );
  assert(
    'third stage +5',
    dayKey(project.services[0]!.stages[2]!.dueDate!) === '2026-03-23',
  );
  assert(
    'completion +5',
    dayKey(project.targetCompletionDate!) === '2026-03-25',
  );

  const again = applyTimelineSlip(project, today);
  assert('idempotent — no change on second pass', again.changed === false);
  assert('slip stays 5', again.slipDays === 5);
}

{
  console.log('\n=== Done stage not shifted; later open stages still move ===');
  const project: TimelineProject = {
    status: 'active',
    services: [
      {
        sortOrder: 0,
        stages: [
          {
            status: 'done',
            sortOrder: 0,
            dueDate: new Date(Date.UTC(2026, 2, 1)),
            plannedDueDate: new Date(Date.UTC(2026, 2, 1)),
          },
          {
            status: 'not_started',
            sortOrder: 1,
            dueDate: new Date(Date.UTC(2026, 2, 8)),
            plannedDueDate: new Date(Date.UTC(2026, 2, 8)),
          },
        ],
      },
    ],
  };
  applyTimelineSlip(project, today);
  assert(
    'done stage keeps historical due',
    dayKey(project.services[0]!.stages[0]!.dueDate!) === '2026-03-01',
  );
  assert(
    'open late stage moves to today',
    dayKey(project.services[0]!.stages[1]!.dueDate!) === '2026-03-10',
  );
}

{
  console.log('\n=== At risk within 3 days ===');
  const project: TimelineProject = {
    status: 'active',
    services: [
      {
        sortOrder: 0,
        stages: [
          {
            status: 'not_started',
            sortOrder: 0,
            dueDate: addDays(today, 2),
            plannedDueDate: addDays(today, 2),
          },
        ],
      },
    ],
  };
  const result = applyTimelineSlip(project, today);
  assert('at_risk', result.scheduleStatus === 'at_risk', `got ${result.scheduleStatus}`);
  assert('no slip', result.slipDays === 0);
}

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
