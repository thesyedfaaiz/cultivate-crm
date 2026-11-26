/**
 * Single display format for dates across the CRM.
 * Date only:  Nov 25, 2026
 * Date+time:  Nov 25, 2026, 10:25 PM
 */

function parseDisplayDate(value?: string | null): Date | null {
  if (!value) return null
  const trimmed = value.trim()
  // Calendar dates (YYYY-MM-DD) as local day — avoid UTC midnight shifting the day.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (dateOnly) {
    const year = Number(dateOnly[1])
    const month = Number(dateOnly[2])
    const day = Number(dateOnly[3])
    return new Date(year, month - 1, day)
  }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) return null
  return date
}

/** Shared date-only display: Nov 25, 2026 */
export function formatDate(value?: string | null) {
  const date = parseDisplayDate(value)
  if (!date) return '—'
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Shared date+time when the clock matters: Nov 25, 2026, 10:25 PM */
export function formatDateTime(value?: string | null) {
  const date = parseDisplayDate(value)
  if (!date) return '—'
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
