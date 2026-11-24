/** Keep this aligned with the server's pagination constants. */
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 100

export interface PageParams {
  page?: number
  pageSize?: number
}

export interface Page<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  pageCount: number
  /** Totals for the same filter across every page, keyed by status or similar. */
  counts?: Record<string, number>
}

export function normalizePage(paging: PageParams = {}) {
  const page = paging.page && paging.page >= 1 ? Math.floor(paging.page) : 1
  const requested =
    paging.pageSize && paging.pageSize >= 1 ? Math.floor(paging.pageSize) : DEFAULT_PAGE_SIZE
  return { page, pageSize: Math.min(requested, MAX_PAGE_SIZE) }
}

export function rangeLabel(page: number, pageSize: number, total: number) {
  if (total <= 0) return '0 results'
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  return `${from}–${to} of ${total}`
}

/**
 * Follows pages for the few screens that join a whole set (the dashboard
 * portfolio, the quote builder's pickers). Directory tables should not use this.
 * Stops after 20 pages so a caller cannot walk an unbounded collection.
 */
export async function collectPages<T>(
  load: (query: PageParams) => Promise<Page<T>>,
  params: PageParams = {},
): Promise<T[]> {
  const pageSize = normalizePage({ pageSize: params.pageSize ?? MAX_PAGE_SIZE }).pageSize
  const first = await load({ ...params, page: 1, pageSize })
  const firstItems = Array.isArray(first?.items) ? first.items.filter(Boolean) : []
  if (!first || first.pageCount == null || first.pageCount <= 1) return firstItems
  const last = Math.min(first.pageCount, 20)
  const rest = await Promise.all(
    Array.from({ length: last - 1 }, (_, index) => load({ ...params, page: index + 2, pageSize })),
  )
  return [firstItems, ...rest.map((page) => (Array.isArray(page?.items) ? page.items : []))].flat()
}
