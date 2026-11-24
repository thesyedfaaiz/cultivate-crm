import { lazy } from 'react'

/**
 * Leaflet plus its stylesheet is a meaningful chunk and only two screens use
 * it, so the map is split out of the main bundle.
 */
export const MapPicker = lazy(() =>
  import('./MapPicker').then((module) => ({ default: module.MapPicker })),
)

export const MarkerMap = lazy(() =>
  import('./MarkerMap').then((module) => ({ default: module.MarkerMap })),
)

export type { MapMarker } from './MarkerMap'
export type { PinTone } from './mapTheme'
