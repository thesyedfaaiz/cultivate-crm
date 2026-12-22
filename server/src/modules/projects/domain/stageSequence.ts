/**
 * Canonical stage order within a project service (sortOrder 0…n−1).
 * Workflow status (Kanban) is separate from execution sequence.
 */

export type StageSequenceStatus = 'not_started' | 'in_progress' | 'review' | 'done' | string;

export interface StageSequenceRow {
  _id?: { toString(): string } | string;
  sortOrder?: number | null;
  status?: StageSequenceStatus | null;
}

export type StageInsertAfter = 'start' | 'end' | string;

export function stageIdOf(stage: StageSequenceRow): string {
  if (typeof stage._id === 'string') return stage._id;
  return stage._id?.toString() ?? '';
}

/** Stable sort by sortOrder, then id string for ties. */
export function sortedStageIds(stages: StageSequenceRow[]): string[] {
  return [...stages]
    .sort((a, b) => {
      const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      if (order !== 0) return order;
      return stageIdOf(a).localeCompare(stageIdOf(b));
    })
    .map((stage) => stageIdOf(stage))
    .filter(Boolean);
}

export function sortedStages<T extends StageSequenceRow>(stages: T[]): T[] {
  return [...stages].sort((a, b) => {
    const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (order !== 0) return order;
    return stageIdOf(a).localeCompare(stageIdOf(b));
  });
}

export function applyStageSortSequence(
  stages: Array<{ _id?: { toString(): string } | string; sortOrder?: number | null }>,
  sequence: string[],
) {
  const byId = new Map(stages.map((stage) => [stageIdOf(stage), stage]));
  sequence.forEach((id, index) => {
    const stage = byId.get(id);
    if (stage) stage.sortOrder = index;
  });
}

/** Insert-after value for UI when editing one stage's position. */
export function stageInsertAfterValue(
  stages: StageSequenceRow[],
  stageId: string,
): StageInsertAfter {
  const ids = sortedStageIds(stages);
  const index = ids.indexOf(stageId);
  if (index <= 0) return 'start';
  if (index === ids.length - 1) return 'end';
  return ids[index - 1]!;
}

/**
 * Build a new id sequence after moving `movedId`.
 * `afterStageId`: start = first; end = last; otherwise immediately after that stage (must not be movedId).
 */
export function sequenceAfterReposition(
  existingIds: string[],
  movedId: string,
  afterStageId: StageInsertAfter,
): string[] {
  if (!existingIds.includes(movedId)) {
    throw new Error('Stage to move was not found on this service.');
  }
  const without = existingIds.filter((id) => id !== movedId);
  let insertAt = without.length;
  if (afterStageId === 'start') {
    insertAt = 0;
  } else if (afterStageId !== 'end') {
    if (afterStageId === movedId) {
      throw new Error('Choose a different position.');
    }
    const afterIndex = without.indexOf(afterStageId);
    if (afterIndex === -1) {
      throw new Error('Stage to insert after was not found on this service.');
    }
    insertAt = afterIndex + 1;
  }
  const next = [...without];
  next.splice(insertAt, 0, movedId);
  return next;
}

export function sequenceFromExplicitOrder(
  existingIds: string[],
  requestedIds: string[],
): string[] {
  if (requestedIds.length !== existingIds.length) {
    throw new Error('Stage list length must match the service.');
  }
  const existing = new Set(existingIds);
  const seen = new Set<string>();
  for (const id of requestedIds) {
    if (!existing.has(id)) throw new Error('Unknown stage in reorder list.');
    if (seen.has(id)) throw new Error('Duplicate stage in reorder list.');
    seen.add(id);
  }
  return [...requestedIds];
}

/** True when a completed stage is listed before a not_started stage (unusual for timeline slip). */
export function orderHasDoneBeforeNotStarted<T extends StageSequenceRow>(ordered: T[]): boolean {
  for (let i = 0; i < ordered.length; i++) {
    if (ordered[i]?.status !== 'done') continue;
    for (let j = i + 1; j < ordered.length; j++) {
      if (ordered[j]?.status === 'not_started') return true;
    }
  }
  return false;
}

export function reorderNeedsConfirmation<T extends StageSequenceRow>(
  ordered: T[],
  fromIndex: number,
  toIndex: number,
): boolean {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= ordered.length) {
    return false;
  }
  const moved = ordered[fromIndex];
  if (!moved) return false;
  if (moved.status && moved.status !== 'not_started') return true;

  const next = [...ordered];
  const [row] = next.splice(fromIndex, 1);
  if (!row) return false;
  next.splice(toIndex, 0, row);
  return orderHasDoneBeforeNotStarted(next);
}