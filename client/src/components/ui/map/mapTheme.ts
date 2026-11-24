import type { LatLngExpression } from 'leaflet'

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const lightUrl = import.meta.env.VITE_MAP_TILES_LIGHT || OSM_URL
const darkUrl = import.meta.env.VITE_MAP_TILES_DARK || ''
const attribution = import.meta.env.VITE_MAP_ATTRIBUTION || OSM_ATTRIBUTION

/**
 * OpenStreetMap raster tiles need no API key and carry enough detail to orient
 * by. There is no official dark OSM style, so dark mode re-tints the same
 * tiles in CSS rather than pulling in a second provider.
 *
 * Point VITE_MAP_TILES_LIGHT / VITE_MAP_TILES_DARK at a keyed provider
 * (MapTiler, Stadia, CARTO) before production traffic — OSM's tile usage
 * policy does not cover it. Setting a dark URL disables the CSS tint.
 */
export const BASEMAPS = {
  light: { url: lightUrl, attribution, tint: false },
  dark: { url: darkUrl || lightUrl, attribution, tint: !darkUrl },
} as const

export const MAX_ZOOM = 18

/** Used when nothing is pinned yet — centred on the continental US. */
export const DEFAULT_CENTER: LatLngExpression = [37.8, -96]
export const DEFAULT_ZOOM = 4
export const PINNED_ZOOM = 15

/** Bright head, deep tip, and the bloom colour around a glass pin. */
export const PIN_TONES = {
  forest: { from: '#9dff7a', to: '#14943a', glow: '#3dff78' },
  orange: { from: '#ffd56a', to: '#e08a1e', glow: '#ffb020' },
  danger: { from: '#ff8d82', to: '#d63b32', glow: '#ff5a4e' },
  gold: { from: '#ffe08a', to: '#c49a3c', glow: '#f0c14a' },
  blue: { from: '#8ee4ff', to: '#2a7ea0', glow: '#5ec8ea' },
  muted: { from: '#dfe8de', to: '#5c6a60', glow: '#9aab9c' },
} as const

export type PinTone = keyof typeof PIN_TONES
