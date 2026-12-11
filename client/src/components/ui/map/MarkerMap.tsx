import { useMemo, type ReactNode } from 'react'
import type { LatLngBoundsExpression } from 'leaflet'
import { Marker, Popup } from 'react-leaflet'
import { useTheme } from '../../theme/ThemeProvider'
import { cn } from '../../../lib/cn'
import { EmptyState } from '../EmptyState'
import { MapCanvas } from './MapCanvas'
import { PINNED_ZOOM, type PinTone } from './mapTheme'
import { brandPin } from './pinIcon'

export type MapMarker = {
  id: string
  lat: number
  lng: number
  tone?: PinTone
  label?: string
  popup?: ReactNode
}

export function MarkerMap({
  markers,
  className,
  emptyMessage = 'No mapped locations yet.',
}: {
  markers: MapMarker[]
  className?: string
  emptyMessage?: string
}) {
  const { resolvedTheme } = useTheme()
  // Fit to the pins so the view is meaningful regardless of how far apart
  // the work is; a single pin gets a sensible street-level zoom instead.
  const bounds = useMemo<LatLngBoundsExpression | undefined>(() => {
    if (markers.length < 2) return undefined
    return markers.map((marker) => [marker.lat, marker.lng] as [number, number])
  }, [markers])

  const single = markers.length === 1 ? markers[0] : undefined

  if (markers.length === 0) {
    return (
      <div
        className={cn(
          'flex h-full min-h-56 items-center justify-center rounded-[18px] border border-dashed border-line/70 text-sm text-muted dark:border-white/10',
          className,
        )}
      >
        <EmptyState compact className="h-full w-full bg-transparent px-4 py-6">
          {emptyMessage}
        </EmptyState>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'h-full min-h-72 overflow-hidden rounded-[18px] border border-line/70 dark:border-white/10',
        className,
      )}
    >
      <MapCanvas
        bounds={bounds}
        center={single ? [single.lat, single.lng] : undefined}
        zoom={single ? PINNED_ZOOM : undefined}
      >
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            position={[marker.lat, marker.lng]}
            icon={brandPin(marker.tone ?? 'forest', marker.label, resolvedTheme)}
          >
            {marker.popup ? <Popup>{marker.popup}</Popup> : null}
          </Marker>
        ))}
      </MapCanvas>
    </div>
  )
}
