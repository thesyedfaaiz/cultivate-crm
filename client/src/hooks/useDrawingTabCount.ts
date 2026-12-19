import { usePagedList } from './usePagedList'
import { tabCountFromPagedList, type TabCount } from '../lib/tabCount'
import { drawingsService } from '../services'

/** Header tab badge for contract/project design tabs — same loader pattern as documents. */
export function useDrawingTabCount(options: {
  enabled: boolean
  projectId?: string
  contractId?: string
  refreshKey?: number
}) {
  const { enabled, projectId, contractId, refreshKey = 0 } = options
  const list = usePagedList({
    enabled: enabled && Boolean(projectId || contractId),
    pageSize: 1,
    filters: { projectId, contractId, refreshKey },
    load: (paging) =>
      drawingsService.list({
        ...paging,
        ...(projectId ? { projectId } : {}),
        ...(contractId ? { contractId } : {}),
      }),
  })

  return {
    list,
    tabCount: tabCountFromPagedList(list) as TabCount,
    total: list.total,
    ready: list.hasLoaded,
  }
}