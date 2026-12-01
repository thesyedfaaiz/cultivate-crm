/**
 * Phase 1 timeline slip: when an open stage's planned due date is past,
 * move that stage and all later open stages forward by the slip (idempotent
 * via plannedDueDate baseline). Done stages keep their historical dates.
 */

export type ScheduleStatus = 'on_track' | 'at_risk' | 'delayed';

export interface TimelineStage {
  status?: string;
  dueDate?: Date | null;
  plannedDueDate?: Date | null;
  sortOrder?: number | null;
}

export interface TimelineService {
  sortOrder?: number | null;
  stages: TimelineStage[];
}

export interface TimelineProject {
  status?: string;
  targetCompletionDate?: Date | null;
  plannedTargetCompletionDate?: Date | null;
  scheduleStatus?: ScheduleStatus | null;
  scheduleSlipDays?: number | null;
  services: TimelineService[];
}

export interface TimelineSlipResult {
  changed: boolean;
  slipDays: number;
  scheduleStatus: ScheduleStatus;
}

const AT_RISK_DAYS = 3;

export function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function addDays(value: Date, days: number): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate() + days));
}

export function daysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((b - a) / 86_400_000);
}

function sameDay(left?: Date | null, right?: Date | null) {
  if (!left && !right) return true;
  if (!left || !right) return false;
  return dayKey(left) === dayKey(right);
}

function orderedStages(project: TimelineProject) {
  const services = [...(project.services ?? [])].sort(
    (a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0),
  );
  const rows: TimelineStage[] = [];
  for (const service of services) {
    const stages = [...(service.stages ?? [])].sort(
      (a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0),
    );
    rows.push(...stages);
  }
  return rows;
}

/** Backfill planned baselines, apply slip, refresh scheduleStatus. Mutates project. */
export function applyTimelineSlip(
  project: TimelineProject,
  today: Date = new Date(),
): TimelineSlipResult {
  let changed = false;
  const stages = orderedStages(project);

  for (const stage of stages) {
    if (stage.dueDate && !stage.plannedDueDate) {
      stage.plannedDueDate = stage.dueDate;
      changed = true;
    }
  }

  if (project.targetCompletionDate && !project.plannedTargetCompletionDate) {
    project.plannedTargetCompletionDate = project.targetCompletionDate;
    changed = true;
  }

  const todayKey = dayKey(today);
  let slipDays = 0;
  let firstLateIndex = -1;

  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i]!;
    if (stage.status === 'done') continue;
    const planned = stage.plannedDueDate;
    if (!planned) continue;
    if (dayKey(planned) < todayKey) {
      firstLateIndex = i;
      slipDays = Math.max(0, daysBetween(planned, today));
      break;
    }
  }

  if (slipDays > 0 && firstLateIndex >= 0) {
    for (let i = firstLateIndex; i < stages.length; i += 1) {
      const stage = stages[i]!;
      if (stage.status === 'done') continue;
      if (!stage.plannedDueDate) continue;
      const nextDue = addDays(stage.plannedDueDate, slipDays);
      if (!sameDay(stage.dueDate, nextDue)) {
        stage.dueDate = nextDue;
        changed = true;
      }
    }

    if (project.plannedTargetCompletionDate) {
      const nextTarget = addDays(project.plannedTargetCompletionDate, slipDays);
      if (!sameDay(project.targetCompletionDate, nextTarget)) {
        project.targetCompletionDate = nextTarget;
        changed = true;
      }
    }
  }

  let scheduleStatus: ScheduleStatus = 'on_track';
  const stillBehindPlan = stages.some(
    (stage) =>
      stage.status !== 'done' &&
      stage.plannedDueDate &&
      dayKey(stage.plannedDueDate) < todayKey,
  );

  if (slipDays > 0 || stillBehindPlan) {
    scheduleStatus = 'delayed';
  } else {
    const riskEnd = dayKey(addDays(today, AT_RISK_DAYS));
    const atRisk = stages.some((stage) => {
      if (stage.status === 'done') return false;
      const due = stage.dueDate ?? stage.plannedDueDate;
      if (!due) return false;
      const key = dayKey(due);
      return key >= todayKey && key <= riskEnd;
    });
    if (atRisk) scheduleStatus = 'at_risk';
  }

  if (project.scheduleStatus !== scheduleStatus) {
    project.scheduleStatus = scheduleStatus;
    changed = true;
  }
  if (Number(project.scheduleSlipDays ?? 0) !== slipDays) {
    project.scheduleSlipDays = slipDays;
    changed = true;
  }

  return { changed, slipDays, scheduleStatus };
}
