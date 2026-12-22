import type { ProjectServiceStage } from '../types/project'

export type StageInsertAfter = 'start' | 'end' | string

export function sortedProjectStages(stages: ProjectServiceStage[]): ProjectServiceStage[] {
  return [...stages].sort((a, b) => {
    const order = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    if (order !== 0) return order
    return a._id.localeCompare(b._id)
  })
}

export function stageInsertAfterValue(
  stages: ProjectServiceStage[],
  stageId: string,
): StageInsertAfter {
  const rows = sortedProjectStages(stages)
  const ids = rows.map((stage) => stage._id)
  const index = ids.indexOf(stageId)
  if (index <= 0) return 'start'
  if (index === ids.length - 1) return 'end'
  return ids[index - 1]!
}

export function moveStageList<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return items
  }
  const next = [...items]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row!)
  return next
}

export function orderHasDoneBeforeNotStarted(stages: ProjectServiceStage[]): boolean {
  for (let i = 0; i < stages.length; i++) {
    if (stages[i]?.status !== 'done') continue
    for (let j = i + 1; j < stages.length; j++) {
      if (stages[j]?.status === 'not_started') return true
    }
  }
  return false
}

export function reorderNeedsConfirmation(
  ordered: ProjectServiceStage[],
  fromIndex: number,
  toIndex: number,
): boolean {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= ordered.length) {
    return false
  }
  const moved = ordered[fromIndex]
  if (!moved) return false
  if (moved.status !== 'not_started') return true
  return orderHasDoneBeforeNotStarted(moveStageList(ordered, fromIndex, toIndex))
}

export function afterStageIdFromInsert(insertAfter: StageInsertAfter): 'start' | 'end' | string {
  if (insertAfter === 'end') return 'end'
  if (insertAfter === 'start') return 'start'
  return insertAfter
}

/** Assumes one row moved via drag-and-drop. */
export function findSingleDragMove(
  beforeIds: string[],
  afterIds: string[],
): { from: number; to: number } | null {
  if (beforeIds.length !== afterIds.length) return null
  if (beforeIds.join(',') === afterIds.join(',')) return null
  for (let from = 0; from < beforeIds.length; from++) {
    if (beforeIds[from] === afterIds[from]) continue
    const movedId = beforeIds[from]
    if (!movedId) return null
    const to = afterIds.indexOf(movedId)
    if (to === -1) return null
    return { from, to }
  }
  return null
}