import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Skeleton } from './Skeleton'
import { Pagination, type PaginationProps } from './Pagination'
import { Toggle } from './Toggle'

export interface DataTableColumn<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  className?: string
  headerClassName?: string
}

export function DataTable<T>({
  columns,
  data,
  getRowId,
  loading = false,
  emptyMessage = 'No records found.',
  emptyIcon,
  onRowClick,
  className,
  toolbar,
  selectable,
  selectedIds,
  onToggleAll,
  onToggleRow,
  pagination,
  /**
   * Fit columns inside the card with no horizontal scroll (default).
   * Pass fit={false} only for rare wide builder tables that must scroll.
   */
  fit = true,
}: {
  columns: Array<DataTableColumn<T>>
  data: T[]
  getRowId: (row: T) => string
  loading?: boolean
  emptyMessage?: string
  emptyIcon?: ReactNode
  onRowClick?: (row: T) => void
  className?: string
  toolbar?: ReactNode
  selectable?: boolean
  selectedIds?: string[]
  onToggleAll?: (checked: boolean) => void
  onToggleRow?: (id: string, checked: boolean) => void
  pagination?: PaginationProps
  fit?: boolean
}) {
  const allSelected = Boolean(data.length && selectedIds && selectedIds.length === data.length)
  const colSpan = columns.length + (selectable ? 1 : 0)
  const showSkeleton = loading && data.length === 0
  const skeletonRows = 6
  // Fit still needs roomy left/right padding so edge columns aren't flush to the shell.
  const cellPad = fit ? 'px-5 py-3.5' : 'px-4 py-3.5'
  const columnCount = columns.length

  function edgeClass(index: number) {
    if (!fit) return undefined
    if (index === 0 && !selectable) return 'pl-6'
    if (index === columnCount - 1) return 'pr-6'
    return undefined
  }

  return (
    <div className={cn('w-full min-w-0 space-y-3', className)}>
      {toolbar ? <div className="min-w-0">{toolbar}</div> : null}

      <div
        className={cn('cultivate-table-shell', !showSkeleton && 'cultivate-reveal')}
        aria-busy={showSkeleton}
      >
        <div className={cn('cultivate-table-scroll', fit && 'cultivate-table-fit')}>
          <table className="text-sm">
            <thead>
              <tr className="cultivate-table-head text-left text-white">
                {selectable ? (
                  <th className={cn('w-12', cellPad, fit && 'pl-6')}>
                    <Toggle
                      size="sm"
                      checked={allSelected}
                      disabled={data.length === 0 || showSkeleton}
                      onChange={(checked) => onToggleAll?.(checked)}
                    />
                  </th>
                ) : null}
                {columns.map((column, index) => (
                  <th
                    key={column.id}
                    className={cn(
                      cellPad,
                      'font-semibold whitespace-nowrap',
                      edgeClass(index),
                      column.headerClassName,
                      column.className,
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {showSkeleton ? (
                Array.from({ length: skeletonRows }, (_, rowIndex) => (
                  <tr key={`skeleton-${rowIndex}`} className="cultivate-glass-row">
                    {selectable ? (
                      <td className={cn(cellPad, fit && 'pl-6')}>
                        <Skeleton className="size-4 rounded" />
                      </td>
                    ) : null}
                    {columns.map((column, index) => (
                      <td key={column.id} className={cn(cellPad, edgeClass(index))}>
                        <Skeleton className="h-4 w-3/4 max-w-48" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr className="cultivate-glass-row">
                  <td colSpan={colSpan} className={cn(cellPad, 'py-10 text-center text-sm text-muted')}>
                    {emptyIcon ? (
                      <div className="mb-2 flex justify-center text-forest-700/80 dark:text-forest-300/80">
                        {emptyIcon}
                      </div>
                    ) : null}
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                data.map((row, rowIndex) => {
                  const id = getRowId(row)
                  const selected = selectedIds?.includes(id)
                  return (
                    <tr
                      key={id}
                      className={cn(
                        'border-b border-white/30 transition last:border-b-0 dark:border-white/8',
                        rowIndex % 2 === 0 ? 'cultivate-glass-row' : 'cultivate-glass-row-alt',
                        onRowClick && 'cursor-pointer hover:bg-forest-500/8',
                        selected && 'bg-gold-500/15 dark:bg-gold-500/20',
                      )}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                    >
                      {selectable ? (
                        <td
                          className={cn(cellPad, fit && 'pl-6')}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Toggle
                            size="sm"
                            checked={Boolean(selected)}
                            onChange={(checked) => onToggleRow?.(id, checked)}
                          />
                        </td>
                      ) : null}
                      {columns.map((column, index) => (
                        <td
                          key={column.id}
                          className={cn(
                            cellPad,
                            'align-middle',
                            // Last column is usually actions; keep it visible inside the clipped shell.
                            fit && index < columnCount - 1 && 'overflow-hidden',
                            edgeClass(index),
                            column.className,
                          )}
                        >
                          {column.cell(row)}
                        </td>
                      ))}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pagination && !showSkeleton ? <Pagination {...pagination} /> : null}
    </div>
  )
}
