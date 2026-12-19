import { useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../lib/api'
import {
  DEFAULT_PAGE_SIZE,
  rangeLabel,
  type Page,
  type PageParams,
} from '../services/pagination'

const EMPTY_COUNTS: Record<string, number> = {}

/**
 * Loads one page, resets to the first page when filters change, and hands the
 * table a footer. `load` is read from a ref so callers can pass an inline function.
 */
export function usePagedList<T, TPage extends Page<T> = Page<T>>({
  enabled = true,
  pageSize = DEFAULT_PAGE_SIZE,
  filters,
  load,
}: {
  enabled?: boolean
  pageSize?: number
  filters?: unknown
  load: (query: PageParams) => Promise<TPage>
}) {
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [result, setResult] = useState<TPage>({
    items: [],
    page: 1,
    pageSize,
    total: 0,
    pageCount: 1,
  } as unknown as TPage)
  const [loading, setLoading] = useState(enabled)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState('')
  const loadRef = useRef(load)
  loadRef.current = load

  const filterKey = JSON.stringify(filters ?? null)
  const [seenFilter, setSeenFilter] = useState(filterKey)
  if (filterKey !== seenFilter) {
    setSeenFilter(filterKey)
    setPage(1)
  }

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    loadRef
      .current({ page, pageSize })
      .then((next) => {
        if (cancelled) return
        if (page > next.pageCount) {
          setPage(next.pageCount)
          return
        }
        setResult(next)
        setHasLoaded(true)
        setError('')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setHasLoaded(true)
        setError(getErrorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [enabled, page, pageSize, filterKey, refresh])

  function reset() {
    setPage(1)
    setRefresh((value) => value + 1)
  }

  return {
    items: result.items,
    page,
    pageCount: result.pageCount,
    total: result.total,
    counts: result.counts ?? EMPTY_COUNTS,
    loading,
    hasLoaded,
    /** True only before the first response. Later reloads keep the current rows. */
    initialLoading: loading && !hasLoaded,
    error,
    setPage,
    reload: () => setRefresh((value) => value + 1),
    reset,
    result,
    pagination: {
      page: result.page,
      pageCount: result.pageCount,
      totalLabel: rangeLabel(result.page, result.pageSize, result.total),
      onChange: setPage,
    },
  }
}
