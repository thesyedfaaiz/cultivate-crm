import type { ReactNode } from 'react'
import type { PageKpiItem } from '../../components/ui/PageKpis'
import { money } from '../../types/contract'
import type { LocationScorecardsResponse } from '../../types/reports'

export function locationSummaryKpiItems(
  data: LocationScorecardsResponse | null,
  icons: {
    active: ReactNode
    onTrack: ReactNode
    attention: ReactNode
    atRisk: ReactNode
    outstanding: ReactNode
    openRevenue: ReactNode
    expectedProfit: ReactNode
    mrr: ReactNode
  },
  options: {
    showFinancials: boolean
    totalsLabel: string
  },
): PageKpiItem[] {
  const totals = data?.totals
  if (!totals) return []

  const items: PageKpiItem[] = [
    {
      id: 'active',
      label: 'Active projects',
      value: totals.activeProjects,
      hint: options.totalsLabel,
      icon: icons.active,
      tone: 'forest',
    },
    {
      id: 'on-track',
      label: 'On track',
      value: totals.onTrack,
      hint: 'Schedule healthy',
      icon: icons.onTrack,
      tone: 'success',
    },
    {
      id: 'attention',
      label: 'Attention',
      value: totals.attention,
      hint: 'Needs a closer look',
      icon: icons.attention,
      tone: 'orange',
    },
    {
      id: 'at-risk',
      label: 'At risk',
      value: totals.atRisk,
      hint: 'Delayed or on hold',
      icon: icons.atRisk,
      tone: 'danger',
    },
  ]

  if (options.showFinancials && totals.financials) {
    const f = totals.financials
    items.push(
      {
        id: 'outstanding',
        label: 'Outstanding',
        value: money(f.outstanding),
        hint: 'All-time receivables',
        icon: icons.outstanding,
        tone: 'orange',
      },
      {
        id: 'open-revenue',
        label: 'Open revenue',
        value: money(f.openRevenue),
        hint: 'In-flight project sell',
        icon: icons.openRevenue,
        tone: 'forest',
      },
      {
        id: 'expected-profit',
        label: 'Expected profit',
        value: money(f.expectedProfit),
        hint: 'Open jobs, estimated',
        icon: icons.expectedProfit,
        tone: 'success',
      },
      {
        id: 'mrr',
        label: 'MRR',
        value: money(f.monthlyRecurringRevenue),
        hint: 'Active maintenance contracts',
        icon: icons.mrr,
        tone: 'gold',
      },
    )
  }

  return items
}