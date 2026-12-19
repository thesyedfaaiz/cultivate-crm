/**
 * Tab badge counts: `undefined` = hidden, `null` = loading spinner, `number` = show value.
 */
export type TabCount = number | null | undefined

export function tabCountStatic(total: number): TabCount {
  return total
}

/** Use for list totals from `usePagedList` (spinner until first response). */
export function tabCountFromPagedList(list: {
  enabled?: boolean
  initialLoading: boolean
  total: number
}): TabCount {
  if (list.enabled === false) return undefined
  if (list.initialLoading) return null
  return list.total
}

/** Use when total is fetched in a separate request (e.g. design tab). */
export function tabCountAsync(visible: boolean, ready: boolean, total: number | null): TabCount {
  if (!visible) return undefined
  if (!ready) return null
  return total ?? 0
}