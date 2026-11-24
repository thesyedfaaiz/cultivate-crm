import { geocoder, geocodingEnabled } from '../../infrastructure/geocoding/Geocoder.js';
import {
  addressTextChanged,
  formatAddressQuery,
  toGeoPoint,
  type AddressInput,
  type StoredAddress,
} from './geo.js';

/**
 * Turns submitted address fields into the stored shape, resolving coordinates
 * in priority order: an explicit map pin, then a geocode of changed text, then
 * whatever was already saved.
 *
 * Geocoding failures are swallowed — an address without a pin is still a valid
 * address, and a third-party outage should never block saving a client.
 */
export async function resolveAddress(
  input: AddressInput,
  previous?: StoredAddress,
): Promise<StoredAddress>;
export async function resolveAddress(
  input: AddressInput | undefined,
  previous?: StoredAddress,
): Promise<StoredAddress | undefined>;
export async function resolveAddress(
  input: AddressInput | undefined,
  previous?: StoredAddress,
): Promise<StoredAddress | undefined> {
  if (!input) return previous;

  const { lat, lng, ...text } = input;
  const base: StoredAddress = { country: 'US', ...text };

  if (typeof lat === 'number' && typeof lng === 'number') {
    return {
      ...base,
      geo: toGeoPoint(lat, lng),
      geocodedAt: new Date(),
      geocodeSource: 'manual',
      geocodeLabel: formatAddressQuery(input) || undefined,
    };
  }

  // An explicit null clears the pin without touching the rest of the address.
  const pinCleared = lat === null || lng === null;
  if (!pinCleared && !addressTextChanged(input, previous) && previous?.geo) {
    return {
      ...base,
      geo: previous.geo,
      geocodedAt: previous.geocodedAt,
      geocodeSource: previous.geocodeSource,
      geocodeLabel: previous.geocodeLabel,
    };
  }

  if (pinCleared || !geocodingEnabled) return base;

  const query = formatAddressQuery(input);
  if (!query) return base;

  try {
    // Street and city are sent separately. An unknown street falls back to the
    // city, so a long address line doesn't hide a place that would have matched.
    const hit = await geocoder.locate({
      street: input.line1,
      city: input.city,
      state: input.state,
      postalCode: input.postalCode,
      country: input.country,
    });
    if (!hit) return base;
    return {
      ...base,
      geo: toGeoPoint(hit.lat, hit.lng),
      geocodedAt: new Date(),
      geocodeSource: hit.source,
      geocodeLabel: hit.label,
    };
  } catch {
    return base;
  }
}
