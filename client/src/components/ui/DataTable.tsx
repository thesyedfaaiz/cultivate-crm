import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { LoadingState } from './Spinner'
import { Pagination } from './Pagination'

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
  onRowClick,
  className,
  toolbar,
  selectable,
  selectedIds,
  onToggleAll,
  onToggleRow,
  pagination,
}: {
  columns: Array<DataTableColumn<T>>
  data: T[]
  getRowId: (row: T) => string
  loading?: boolean
  emptyMessage?: string
  onRowClick?: (row: T) => void
  className?: string
  toolbar?: ReactNode
  selectable?: boolean
  selectedIds?: string[]
  onToggleAll?: (checked: boolean) => void
  onToggleRow?: (id: string, checked: boolean) => void
  pagination?: {
    page: number
    pageCount: number
    totalLabel?: string
    onChange: (page: number) => void
  }
}) {
  const allSelected = Boolean(data.length && selectedIds && selectedIds.length === data.length)
  const colSpan = columns.length + (selectable ? 1 : 0)

  return (
    <div className={cn('space-y-3', className)}>
      {toolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-3">{toolbar}</div>
      ) : null}

      {loading ? (
        <LoadingState label="Loading…" />
      ) : (
        <div className="overflow-x-auto rounded-[18px]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="cultivate-table-head text-left text-white">
                {selectable ? (
                  <th className="w-12 px-4 py-3.5 first:rounded-tl-[18px]">
                    <input
                      type="checkbox"
                      className="accent-gold-500"
                      checked={allSelected}
                      disabled={data.length === 0}
                      onChange={(event) => onToggleAll?.(event.target.checked)}
                    />
                  </th>
                ) : null}
                {columns.map((column, index) => (
                  <th
                    key={column.id}
                    className={cn(
                      'px-4 py-3.5 font-semibold whitespace-nowrap',
                      !selectable && index === 0 && 'rounded-tl-[18px]',
                      index === columns.length - 1 && 'rounded-tr-[18px]',
                      column.headerClassName,
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr className="bg-cream-50">
                  <td
                    colSpan={colSpan}
                    className="rounded-b-[18px] px-4 py-10 text-center text-sm text-muted"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                data.map((row, rowIndex) => {
                  const id = getRowId(row)
                  const selected = selectedIds?.includes(id)
                  const isLast = rowIndex === data.length - 1
                  return (
                    <tr
                      key={id}
                      className={cn(
                        'border-b border-line/60 transition last:border-b-0',
                        rowIndex % 2 === 0 ? 'bg-cream-50' : 'bg-cream-100/80',
                        onRowClick && 'cursor-pointer hover:bg-gold-500/10',
                        selected && 'bg-gold-500/15 dark:bg-gold-500/20',
                      )}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                    >
                      {selectable ? (
                        <td
                          className={cn('px-4 py-3.5', isLast && 'rounded-bl-[18px]')}
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            className="accent-forest-700"
                            checked={Boolean(selected)}
                            onChange={(event) => onToggleRow?.(id, event.target.checked)}
                          />
                        </td>
                      ) : null}
                      {columns.map((column, columnIndex) => (
                        <td
                          key={column.id}
                          className={cn(
                            'px-4 py-3.5 align-middle',
                            isLast && !selectable && columnIndex === 0 && 'rounded-bl-[18px]',
                            isLast && columnIndex === columns.length - 1 && 'rounded-br-[18px]',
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
      )}

      {pagination ? <Pagination {...pagination} /> : null}
    </div>
  )
}
