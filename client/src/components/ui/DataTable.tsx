import { Fragment, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { ChevronRight, GripVertical } from 'lucide-react'
import { cn } from '../../lib/cn'
import { EmptyState } from './EmptyState'
import { Skeleton } from './Skeleton'
import { Pagination, type PaginationProps } from './Pagination'
import { Toggle } from './Toggle'

export interface DataTableColumn<T> {
  id: string
  header: ReactNode
  cell: (row: T) => ReactNode
  className?: string
  headerClassName?: string
  /** When the table uses `fit`, cells clip overflow by default — set for chips and pills. */
  noClip?: boolean
}

/** First real name column. A "#" or blank header is not the row's identity. */
function leadColumnIndex<T>(columns: Array<DataTableColumn<T>>) {
  return columns.findIndex((column) => {
    if (typeof column.header !== 'string') return false
    const label = column.header.trim()
    return label.length > 1 && label !== '#'
  })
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
  compact = false,
  bodyScroll = false,
  renderExpanded,
  expandedId = null,
  onExpandedChange,
  /** When true, clicking the row toggles the detail panel. The chevron always toggles. */
  expandOnRowClick = false,
  /** Drag handle column; calls `onReorderRows` with the new row order. Kanban status drag stays separate. */
  reorderable = false,
  onReorderRows,
  reorderDisabled = false,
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
  /** Shorter rows and less cell padding. */
  compact?: boolean
  /** Fill the parent and scroll rows inside the table. The header stays put. */
  bodyScroll?: boolean
  /** Detail panel rendered under a row. Presence of this prop enables the expand column. */
  renderExpanded?: (row: T) => ReactNode
  expandedId?: string | null
  onExpandedChange?: (id: string | null, row: T | null) => void
  expandOnRowClick?: boolean
  reorderable?: boolean
  onReorderRows?: (ordered: T[]) => void
  reorderDisabled?: boolean
}) {
  const expandable = Boolean(renderExpanded)
  const dragIndex = useRef<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)
  const allSelected = Boolean(data.length && selectedIds && selectedIds.length === data.length)
  const colSpan =
    columns.length + (selectable ? 1 : 0) + (expandable ? 1 : 0) + (reorderable ? 1 : 0)
  const canReorder = reorderable && Boolean(onReorderRows) && !reorderDisabled

  function moveRows(from: number, to: number) {
    if (!onReorderRows || from === to || from < 0 || to < 0 || from >= data.length || to >= data.length) {
      return
    }
    const next = [...data]
    const [row] = next.splice(from, 1)
    next.splice(to, 0, row!)
    onReorderRows(next)
  }

  function onRowDragStart(index: number, event: DragEvent) {
    if (!canReorder) return
    dragIndex.current = index
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }

  function onRowDrop(index: number) {
    if (!canReorder) return
    const from = dragIndex.current
    dragIndex.current = null
    setDragOver(null)
    if (from == null) return
    moveRows(from, index)
  }

  function toggleExpanded(id: string, row: T) {
    const next = expandedId === id ? null : id
    onExpandedChange?.(next, next ? row : null)
  }
  const showSkeleton = loading && data.length === 0
  const skeletonRows = 6
  const leadIndex = leadColumnIndex(columns)
  // Fit still needs roomy left/right padding so edge columns aren't flush to the shell.
  const cellPad = compact ? 'px-2.5 py-1' : fit ? 'px-5 py-3.5' : 'px-4 py-3.5'
  const columnCount = columns.length
  const edgeStart = compact ? 'pl-3.5' : 'pl-6'
  const edgeEnd = compact ? 'pr-3.5' : 'pr-6'

  function edgeClass(index: number) {
    if (!fit) return undefined
    if (index === 0 && !selectable) return edgeStart
    if (index === columnCount - 1) return edgeEnd
    return undefined
  }

  return (
    <div
      className={cn(
        'w-full min-w-0',
        bodyScroll ? 'flex min-h-0 flex-1 flex-col' : compact ? 'space-y-2' : 'space-y-3',
        className,
      )}
    >
      {toolbar ? <div className="min-w-0">{toolbar}</div> : null}

      <div
        className={cn(
          'cultivate-table-shell',
          bodyScroll && 'flex min-h-0 flex-1 flex-col',
          !showSkeleton && 'cultivate-reveal',
        )}
        aria-busy={showSkeleton}
      >
        <div
          className={cn(
            'cultivate-table-scroll',
            fit && 'cultivate-table-fit',
            bodyScroll && 'min-h-0 flex-1 overflow-y-auto',
          )}
        >
          <table className={compact ? 'text-xs' : 'text-sm'}>
            <thead>
              <tr
                className={cn(
                  'cultivate-table-head text-left text-xs text-white',
                  bodyScroll && 'sticky top-0 z-10',
                )}
              >
                {selectable ? (
                  <th className={cn('w-12', cellPad, fit && edgeStart)}>
                    <Toggle
                      size="sm"
                      checked={allSelected}
                      disabled={data.length === 0 || showSkeleton}
                      onChange={(checked) => onToggleAll?.(checked)}
                    />
                  </th>
                ) : null}
                {expandable ? (
                  <th
                    className={cn('w-10', cellPad)}
                    aria-label="Expand"
                  />
                ) : null}
                {reorderable ? (
                  <th className={cn('w-10', cellPad, fit && !selectable && !expandable && edgeStart)} aria-label="Reorder" />
                ) : null}
                {columns.map((column, index) => (
                  <th
                    key={column.id}
                    className={cn(
                      cellPad,
                      'font-semibold whitespace-nowrap',
                      edgeClass(index),
                      leadIndex === index && 'cultivate-table-lead',
                      leadIndex === 0 && index === 0 && 'cultivate-table-pin',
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
                      <td className={cn(cellPad, fit && edgeStart)}>
                        <Skeleton className="size-4 rounded" />
                      </td>
                    ) : null}
                    {expandable ? (
                      <td className={cellPad}>
                        <Skeleton className="size-4 rounded" />
                      </td>
                    ) : null}
                    {reorderable ? (
                      <td className={cellPad}>
                        <Skeleton className="size-4 rounded" />
                      </td>
                    ) : null}
                    {columns.map((column, index) => (
                      <td
                        key={column.id}
                        className={cn(
                          cellPad,
                          edgeClass(index),
                          leadIndex === index && 'cultivate-table-lead',
                          leadIndex === 0 && index === 0 && 'cultivate-table-pin',
                        )}
                      >
                        <Skeleton className="h-4 w-3/4 max-w-48" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr className="cultivate-glass-row">
                  <td colSpan={colSpan} className="p-0">
                    <EmptyState compact icon={emptyIcon} className="py-10">
                      {emptyMessage}
                    </EmptyState>
                  </td>
                </tr>
              ) : (
                data.map((row, rowIndex) => {
                  const id = getRowId(row)
                  const selected = selectedIds?.includes(id)
                  const isExpanded = expandable && expandedId === id
                  const interactive = Boolean(onRowClick || (expandable && expandOnRowClick))
                  return (
                    <Fragment key={id}>
                      <tr
                        className={cn(
                          'border-b border-line transition',
                          !isExpanded && 'last:border-b-0',
                          rowIndex % 2 === 0 ? 'cultivate-glass-row' : 'cultivate-glass-row-alt',
                          interactive && 'cursor-pointer hover:bg-forest-500/8',
                          selected && 'bg-gold-500/15 dark:bg-gold-500/20',
                          isExpanded && 'bg-forest-500/8',
                          canReorder && dragOver === rowIndex && 'ring-1 ring-inset ring-brand/50',
                        )}
                        onDragOver={
                          canReorder
                            ? (event) => {
                                event.preventDefault()
                                setDragOver(rowIndex)
                              }
                            : undefined
                        }
                        onDragLeave={
                          canReorder
                            ? () => setDragOver((current) => (current === rowIndex ? null : current))
                            : undefined
                        }
                        onDrop={
                          canReorder
                            ? (event) => {
                                event.preventDefault()
                                event.stopPropagation()
                                onRowDrop(rowIndex)
                              }
                            : undefined
                        }
                        onClick={
                          onRowClick
                            ? () => onRowClick(row)
                            : expandable && expandOnRowClick
                              ? () => toggleExpanded(id, row)
                              : undefined
                        }
                      >
                        {selectable ? (
                          <td
                            className={cn(cellPad, fit && edgeStart)}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Toggle
                              size="sm"
                              checked={Boolean(selected)}
                              onChange={(checked) => onToggleRow?.(id, checked)}
                            />
                          </td>
                        ) : null}
                        {reorderable ? (
                          <td
                            className={cn(cellPad, 'w-10')}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={cn(
                                'inline-flex items-center justify-center rounded-lg text-muted',
                                canReorder
                                  ? 'cursor-grab touch-none hover:bg-forest-500/10 hover:text-ink active:cursor-grabbing'
                                  : 'cursor-not-allowed opacity-40',
                                compact ? 'size-6' : 'size-7',
                              )}
                              aria-label="Reorder stage"
                              disabled={!canReorder}
                              draggable={canReorder}
                              onDragStart={(event) => onRowDragStart(rowIndex, event)}
                              onDragEnd={() => {
                                dragIndex.current = null
                                setDragOver(null)
                              }}
                            >
                              <GripVertical className={compact ? 'size-3.5' : 'size-4'} />
                            </button>
                          </td>
                        ) : null}
                        {expandable ? (
                          <td className={cn(cellPad, 'w-10')}>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-label={isExpanded ? 'Collapse row' : 'Expand row'}
                              className={cn(
                                'inline-flex items-center justify-center rounded-lg text-forest-800 hover:bg-forest-500/10 dark:text-forest-100',
                                compact ? 'size-6' : 'size-7',
                              )}
                              onClick={(event) => {
                                event.preventDefault()
                                event.stopPropagation()
                                toggleExpanded(id, row)
                              }}
                            >
                              <ChevronRight
                                className={cn(
                                  'transition',
                                  compact ? 'size-3.5' : 'size-4',
                                  isExpanded && 'rotate-90',
                                )}
                              />
                            </button>
                          </td>
                        ) : null}
                        {columns.map((column, index) => (
                          <td
                            key={column.id}
                            className={cn(
                              cellPad,
                              'align-middle',
                              // Last column is usually actions; keep it visible inside the clipped shell.
                              fit && index < columnCount - 1 && !column.noClip && 'overflow-hidden',
                              edgeClass(index),
                              leadIndex === index && 'cultivate-table-lead',
                              leadIndex === 0 && index === 0 && 'cultivate-table-pin',
                              column.className,
                            )}
                          >
                            {column.cell(row)}
                          </td>
                        ))}
                      </tr>
                      {isExpanded && renderExpanded ? (
                        <tr
                          data-expanded-row={id}
                          className="border-b border-line bg-forest-500/[0.04] last:border-b-0"
                        >
                          <td colSpan={colSpan} className="p-0">
                            <div className={compact ? 'px-3 py-2' : 'px-4 py-3'}>{renderExpanded(row)}</div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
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
