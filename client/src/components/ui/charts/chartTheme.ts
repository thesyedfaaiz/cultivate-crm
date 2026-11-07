import { useMemo } from 'react'
import { useTheme } from '../../theme/ThemeProvider'

/** Shared chart tokens — keep visuals aligned with Cultivate brand colors. */

export type ChartTone = 'forest' | 'gold' | 'orange' | 'danger' | 'muted' | 'blue' | 'success'

/** Static fallbacks used before hydration / outside the browser. */
export const chartColors: Record<ChartTone, string> = {
  forest: '#2f6b2d',
  gold: '#b8923d',
  orange: '#c47a2c',
  danger: '#c0392b',
  muted: '#9aa394',
  blue: '#3b82a0',
  success: '#2f6b2d',
}

export const chartToneSoft: Record<ChartTone, string> = {
  forest: 'bg-forest-100 text-forest-700 dark:bg-forest-500/20 dark:text-forest-300',
  gold: 'bg-gold-100 text-gold-700 dark:bg-gold-500/20 dark:text-gold-300',
  orange: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
  danger: 'bg-red-100 text-danger dark:bg-red-500/20 dark:text-red-300',
  muted: 'bg-cream-200 text-muted',
  blue: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
}

export const chartBarFill: Record<ChartTone, string> = {
  forest: 'bg-forest-600',
  gold: 'bg-gold-500',
  orange: 'bg-orange-500',
  danger: 'bg-red-500',
  muted: 'bg-cream-400',
  blue: 'bg-sky-500',
  success: 'bg-forest-500',
}

export const chartTrack = 'bg-cream-200 dark:bg-cream-300/40'

const FALLBACKS = {
  ink: '#152018',
  muted: '#6d7669',
  line: '#e6ddd0',
  cream50: '#fffdf9',
  cream100: '#fdf8f2',
  cream200: '#f9f1e6',
  cream300: '#f0e4d4',
  forest500: '#2f6b2d',
  forest600: '#245022',
  forest400: '#4f8f4a',
  gold500: '#b8923d',
  danger: '#c0392b',
  warning: '#b7791f',
  success: '#2f6b2d',
  orange: '#c47a2c',
  blue: '#3b82a0',
} as const

function readCssVar(name: string, fallback: string) {
  if (typeof window === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

export type ChartThemeTokens = {
  resolvedTheme: 'light' | 'dark'
  ink: string
  muted: string
  line: string
  cream50: string
  cream100: string
  cream200: string
  cream300: string
  track: string
  grid: string
  axis: string
  tooltipBg: string
  tooltipBorder: string
  tones: Record<ChartTone, string>
  series: string[]
}

export function resolveChartTheme(resolvedTheme: 'light' | 'dark' = 'light'): ChartThemeTokens {
  const ink = readCssVar('--color-ink', FALLBACKS.ink)
  const muted = readCssVar('--color-muted', FALLBACKS.muted)
  const line = readCssVar('--color-line', FALLBACKS.line)
  const cream50 = readCssVar('--color-cream-50', FALLBACKS.cream50)
  const cream100 = readCssVar('--color-cream-100', FALLBACKS.cream100)
  const cream200 = readCssVar('--color-cream-200', FALLBACKS.cream200)
  const cream300 = readCssVar('--color-cream-300', FALLBACKS.cream300)
  const forest500 = readCssVar('--color-forest-500', FALLBACKS.forest500)
  const forest600 = readCssVar('--color-forest-600', FALLBACKS.forest600)
  const forest400 = readCssVar('--color-forest-400', FALLBACKS.forest400)
  const gold500 = readCssVar('--color-gold-500', FALLBACKS.gold500)
  const danger = readCssVar('--color-danger', FALLBACKS.danger)
  const warning = readCssVar('--color-warning', FALLBACKS.warning)
  const success = readCssVar('--color-success', FALLBACKS.success)

  const tones: Record<ChartTone, string> = {
    forest: forest500,
    gold: gold500,
    orange: FALLBACKS.orange,
    danger,
    muted: muted,
    blue: FALLBACKS.blue,
    success,
  }

  return {
    resolvedTheme,
    ink,
    muted,
    line,
    cream50,
    cream100,
    cream200,
    cream300,
    track: cream200,
    grid: line,
    axis: muted,
    tooltipBg: cream50,
    tooltipBorder: line,
    tones,
    series: [forest600, gold500, FALLBACKS.orange, danger, FALLBACKS.blue, forest400, warning],
  }
}

/** Live chart palette that updates when light/dark mode changes. */
export function useChartTheme() {
  const { resolvedTheme } = useTheme()
  return useMemo(() => resolveChartTheme(resolvedTheme), [resolvedTheme])
}

export function toneColor(theme: ChartThemeTokens, tone?: ChartTone, explicit?: string) {
  if (explicit) return explicit
  return theme.tones[tone ?? 'forest']
}

export function formatChartPercent(value: number, digits = 0) {
  if (!Number.isFinite(value)) return '0%'
  return `${value.toFixed(digits)}%`
}

export function formatChartNumber(value: number) {
  if (!Number.isFinite(value)) return '0'
  return new Intl.NumberFormat('en-US').format(value)
}
