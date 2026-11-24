import { useEffect, useRef, type ReactNode } from 'react'
import type { LatLngBoundsExpression, LatLngExpression, Map as LeafletMap } from 'leaflet'
import { MapContainer, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { useTheme } from '../../theme/ThemeProvider'
import { cn } from '../../../lib/cn'
import { BASEMAPS, DEFAULT_CENTER, DEFAULT_ZOOM, MAX_ZOOM } from './mapTheme'

/**
 * Owns the viewport. Leaflet measures its container on mount, which inside a
 * drawer or a card that is still laying out gives the wrong size and leaves
 * the tile layer on a stale zoom. Re-applying the view on every real resize —
 * not just on mount — makes the result independent of that timing.
 */
function ViewController({
  center,
  zoom,
  bounds,
}: {
  center?: LatLngExpression
  zoom?: number
  bounds?: LatLngBoundsExpression
}) {
  const map = useMap()
  const view = useRef({ center, zoom, bounds })
  view.current = { center, zoom, bounds }

  useEffect(() => {
    const container = map.getContainer()

    // Programmatic view changes run unanimated: invalidateSize() starts a
    // pan animation of its own, and Leaflet discards the fitBounds zoom
    // animation queued behind it, leaving the map on its initial zoom.
    const apply = () => {
      map.invalidateSize({ animate: false, pan: false })
      const { center: c, zoom: z, bounds: b } = view.current
      if (b) {
        map.fitBounds(b, { padding: [36, 36], maxZoom: 12, animate: false })
      } else if (c) {
        map.setView(c, z ?? map.getZoom(), { animate: false })
      }
    }

    let size = `${container.clientWidth}x${container.clientHeight}`
    const observer = new ResizeObserver(() => {
      const next = `${container.clientWidth}x${container.clientHeight}`
      if (next === size) return
      size = next
      apply()
    })
    observer.observe(container)

    const frame = window.requestAnimationFrame(apply)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [map, center, zoom, bounds])

  return null
}

/**
 * react-leaflet freezes className on first render (`useState({ className })`)
 * so Leaflet's own class mutations survive, which means a theme-dependent
 * class has to be toggled on the container directly.
 */
function TintClass({ tinted }: { tinted: boolean }) {
  const map = useMap()

  useEffect(() => {
    const container = map.getContainer()
    container.classList.toggle('cultivate-map-tinted', tinted)
  }, [map, tinted])

  return null
}

export function MapCanvas({
  children,
  center = DEFAULT_CENTER,
  zoom = DEFAULT_ZOOM,
  bounds,
  className,
  interactive = true,
  onReady,
}: {
  children?: ReactNode
  center?: LatLngExpression
  zoom?: number
  bounds?: LatLngBoundsExpression
  className?: string
  interactive?: boolean
  onReady?: (map: LeafletMap) => void
}) {
  const { resolvedTheme } = useTheme()
  const basemap = BASEMAPS[resolvedTheme === 'dark' ? 'dark' : 'light']

  return (
    <MapContainer
      center={center}
      zoom={zoom}
      maxZoom={MAX_ZOOM}
      /* Fading tiles can stall at opacity 0 when the container resizes while
         the map mounts inside a drawer or a card. */
      fadeAnimation={false}
      scrollWheelZoom={interactive}
      dragging={interactive}
      doubleClickZoom={interactive}
      zoomControl={interactive}
      attributionControl
      className={cn('h-full w-full rounded-[18px]', className)}
      ref={onReady}
    >
      {/* Keyed so switching theme swaps the tile layer instead of patching it. */}
      <TileLayer
        key={basemap.url}
        url={basemap.url}
        attribution={basemap.attribution}
        maxZoom={MAX_ZOOM}
      />
      <TintClass tinted={basemap.tint} />
      <ViewController center={center} zoom={zoom} bounds={bounds} />
      {children}
    </MapContainer>
  )
}
