import type { LocationScorecardsResponse } from '../types/reports'

function csvEscape(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

function moneyCell(value: number | undefined) {
  if (value === undefined) return ''
  return value.toFixed(2)
}

export function locationScorecardsToCsv(
  data: LocationScorecardsResponse,
  options: { showFinancials: boolean; totalsLabel: string },
) {
  const headers = [
    'Branch',
    'Code',
    'Active projects',
    'On track',
    'Attention',
    'At risk',
  ]
  if (options.showFinancials) {
    headers.push(
      'Contract value',
      'Received',
      'Outstanding',
      'Open revenue',
      'Expected profit',
      'MRR',
    )
  }

  const lines = data.locations.map((row) => {
    const cells = [
      row.name,
      row.code ?? '',
      String(row.activeProjects),
      String(row.onTrack),
      String(row.attention),
      String(row.atRisk),
    ]
    if (options.showFinancials) {
      cells.push(
        moneyCell(row.financials?.contractValue),
        moneyCell(row.financials?.received),
        moneyCell(row.financials?.outstanding),
        moneyCell(row.financials?.openRevenue),
        moneyCell(row.financials?.expectedProfit),
        moneyCell(row.financials?.monthlyRecurringRevenue),
      )
    }
    return cells.map(csvEscape).join(',')
  })

  const totals = data.totals
  const totalCells = [
    options.totalsLabel,
    '',
    String(totals.activeProjects),
    String(totals.onTrack),
    String(totals.attention),
    String(totals.atRisk),
  ]
  if (options.showFinancials && totals.financials) {
    const f = totals.financials
    totalCells.push(
      moneyCell(f.contractValue),
      moneyCell(f.received),
      moneyCell(f.outstanding),
      moneyCell(f.openRevenue),
      moneyCell(f.expectedProfit),
      moneyCell(f.monthlyRecurringRevenue),
    )
  }
  lines.push(totalCells.map(csvEscape).join(','))

  return [headers.map(csvEscape).join(','), ...lines].join('\n')
}

export function downloadCsvFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}