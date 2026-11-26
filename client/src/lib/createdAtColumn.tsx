import type { DataTableColumn } from '../components/ui'
import { formatDate } from './formatDate'

/** Created at column using shared formatDate (Nov 25, 2026). */
export function createdAtColumn<T extends { createdAt?: string | null }>(): DataTableColumn<T> {
  return {
    id: 'createdAt',
    header: 'Created at',
    className: 'w-32',
    cell: (row) => <span className="text-sm text-muted">{formatDate(row.createdAt)}</span>,
  }
}
