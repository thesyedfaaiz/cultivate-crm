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
  forest:
    'border-[#8ed99a] bg-[#d6f6da] text-[#0b7a12] [--badge-fill:#d6f6da] dark:border-[#1c8a3c] dark:bg-[#0b7a12]/30 dark:text-[#7dce86] dark:[--badge-fill:#12331a]',
  gold: 'border-[#e7d09a] bg-[#fff6dc] text-[#a07a1a] [--badge-fill:#fff6dc] dark:border-[#c49a3c] dark:bg-[#c49a3c]/25 dark:text-[#f0d078] dark:[--badge-fill:#2a2414]',
  orange:
    'border-[#f0c27a] bg-[#fff1d6] text-[#d97706] [--badge-fill:#fff1d6] dark:border-[#e8a33d] dark:bg-[#e08a1e]/25 dark:text-[#ffc14d] dark:[--badge-fill:#2c2010]',
  danger:
    'border-[#f3b4ae] bg-[#ffe8e4] text-[#d64545] [--badge-fill:#ffe8e4] dark:border-[#e07068] dark:bg-[#e05252]/25 dark:text-[#ff9a90] dark:[--badge-fill:#2c1414]',
  muted:
    'border-[#d5ddd4] bg-[#f3f6f3] text-[#5c6b60] [--badge-fill:#f3f6f3] dark:border-white/15 dark:bg-white/8 dark:text-[#c5d0c8] dark:[--badge-fill:#1a221c]',
  blue: 'border-[#9fd4ea] bg-[#e5f6fb] text-[#1f6f8a] [--badge-fill:#e5f6fb] dark:border-[#3b82a0] dark:bg-[#3b82a0]/25 dark:text-[#8fd4ea] dark:[--badge-fill:#102028]',
  success:
    'border-[#8ed99a] bg-[#d8f8dc] text-[#0b7a12] [--badge-fill:#d8f8dc] dark:border-[#1c8a3c] dark:bg-[#0b7a12]/30 dark:text-[#7dce86] dark:[--badge-fill:#12331a]',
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

export const chartTrack = 'bg-white/40 dark:bg-white/10'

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

const TONE_GRADIENT: Record<ChartTone, { light: [string, string]; dark: [string, string] }> = {
  forest: { light: ['#6ed56f', '#1b6b32'], dark: ['#7ef0a0', '#16803c'] },
  success: { light: ['#7ade78', '#24914a'], dark: ['#8cf5ae', '#1a8a48'] },
  gold: { light: ['#f0d078', '#b8923d'], dark: ['#f6d98a', '#c49a3c'] },
  orange: { light: ['#ffc14d', '#e08a1e'], dark: ['#ffd36a', '#e8a33d'] },
  danger: { light: ['#ff8a7e', '#d64545'], dark: ['#ff9a90', '#e05252'] },
  muted: { light: ['#c5d0c4', '#6d7669'], dark: ['#6a7b6c', '#2a3830'] },
  blue: { light: ['#6ec4e0', '#2f7f9c'], dark: ['#7ed4f0', '#2a6a86'] },
}

/** Brighter stop first, deeper stop second. Same hue in both modes, no white wash. */
export function toneGradientStops(theme: ChartThemeTokens, tone?: ChartTone) {
  const pair = TONE_GRADIENT[tone ?? 'forest']
  const [from, to] = theme.resolvedTheme === 'dark' ? pair.dark : pair.light
  return { from, to }
}

export function formatChartPercent(value: number, digits = 0) {
  if (!Number.isFinite(value)) return '0%'
  return `${value.toFixed(digits)}%`
}

export function formatChartNumber(value: number) {
  if (!Number.isFinite(value)) return '0'
  return new Intl.NumberFormat('en-US').format(value)
}
