import { useEffect, useMemo, useRef, useState } from 'react'
import { Crosshair, MapPin, X } from 'lucide-react'
import { Marker, useMapEvents } from 'react-leaflet'
import type { LatLngExpression } from 'leaflet'
import { useTheme } from '../../theme/ThemeProvider'
import { cn } from '../../../lib/cn'
import { organizationService } from '../../../services'
import type { AddressQuery, GeocodeHit } from '../../../services/organization.types'
import type { LatLng } from '../../../types/client'
import { Button } from '../Button'
import { Combobox } from '../Combobox'
import { MapCanvas } from './MapCanvas'
import { PINNED_ZOOM } from './mapTheme'
import { brandPin } from './pinIcon'

function ClickCapture({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({
    click: (event) => onPick({ lat: event.latlng.lat, lng: event.latlng.lng }),
  })
  return null
}

function isAbort(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'ERR_CANCELED'
  )
}

/**
 * Drops a pin on the map for an address. The pin is authoritative — when one
 * is set the server stores it as-is instead of geocoding the typed address.
 * The search box suggests places as you type. "Find address" looks up the
 * street and city separately, and falls back to the city when the street
 * isn't on the map.
 */
export function MapPicker({
  value,
  onChange,
  onSelect,
  address,
  className,
}: {
  value: LatLng | null
  onChange: (point: LatLng | null) => void
  /** A chosen suggestion. The parent can copy its street and city into the form. */
  onSelect?: (hit: GeocodeHit) => void
  /** Street, city, and state from the fields above the map. */
  address?: AddressQuery
  className?: string
}) {
  const { resolvedTheme } = useTheme()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<GeocodeHit[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle')
  const [locating, setLocating] = useState(false)
  const [located, setLocated] = useState('')
  const pickedQuery = useRef('')

  const center = useMemo<LatLngExpression | undefined>(
    () => (value ? [value.lat, value.lng] : undefined),
    [value],
  )

  const canLocate = [address?.street, address?.city, address?.state, address?.postalCode, address?.country].some(
    (part) => part?.trim(),
  )

  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) {
      setHits([])
      setStatus('idle')
      return
    }
    if (q === pickedQuery.current) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setStatus('loading')
      organizationService
        .suggest(q, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) return
          setHits(next)
          setStatus(next.length ? 'idle' : 'empty')
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || isAbort(error)) return
          setHits([])
          setStatus('error')
        })
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  function choose(hit: GeocodeHit) {
    pickedQuery.current = hit.label
    setQuery(hit.label)
    setHits([])
    setStatus('idle')
    setLocated('')
    if (onSelect) onSelect(hit)
    else onChange({ lat: hit.lat, lng: hit.lng })
  }

  async function findFromFields() {
    if (!canLocate || !address) return
    setLocating(true)
    setLocated('')
    try {
      const hit = await organizationService.locate(address)
      if (!hit) {
        setLocated('No match. Drop the pin on the map.')
        return
      }
      onChange({ lat: hit.lat, lng: hit.lng })
      setLocated(hit.label)
    } catch {
      setLocated('Lookup unavailable. Drop the pin on the map.')
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      <Combobox
        query={query}
        onQueryChange={(value) => {
          pickedQuery.current = ''
          setQuery(value)
          setLocated('')
        }}
        options={hits}
        getOptionId={(hit) => hit.placeId}
        getOptionLabel={(hit) => hit.name}
        getOptionDescription={(hit) => hit.label}
        onSelect={choose}
        loading={status === 'loading'}
        emptyText={status === 'empty' ? 'No matches. Try the city name, or drop the pin.' : undefined}
        errorText={status === 'error' ? 'Lookup unavailable. Drop the pin on the map.' : undefined}
        placeholder="Search a city or street"
        ariaLabel="Search a city or street"
      />

      <div className="relative z-0 h-56 overflow-hidden rounded-[18px] border border-line/70 dark:border-white/10">
        <MapCanvas center={center} zoom={value ? PINNED_ZOOM : undefined}>
          <ClickCapture onPick={onChange} />
          {value ? (
            <Marker
              position={[value.lat, value.lng]}
              icon={brandPin('forest', undefined, resolvedTheme)}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const { lat, lng } = event.target.getLatLng()
                  onChange({ lat, lng })
                },
              }}
            />
          ) : null}
        </MapCanvas>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={findFromFields}
          disabled={locating || !canLocate}
        >
          <Crosshair className="size-3.5" />
          {locating ? 'Searching…' : 'Find address'}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            <X className="size-3.5" />
            Clear pin
          </Button>
        ) : null}
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
          <MapPin className="size-3.5 shrink-0" />
          {value
            ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}`
            : 'Click the map to place this address'}
        </span>
      </div>

      {located ? <p className="truncate text-xs text-muted" title={located}>{located}</p> : null}
    </div>
  )
}
