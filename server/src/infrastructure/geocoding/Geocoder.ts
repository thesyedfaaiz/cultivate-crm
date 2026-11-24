import { env } from '../../config/env.js';
import type { GeocodeSource } from '../../shared/domain/geo.js';

export interface GeocodeAddressParts {
  line1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  /** Full place description, suitable for a suggestion row. */
  label: string;
  /** Short name, usually the street or the city. */
  name: string;
  placeId: string;
  source: GeocodeSource;
  address?: GeocodeAddressParts;
}

/** Structured fields. A blank field is omitted rather than sent as an empty token. */
export interface AddressQuery {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface Geocoder {
  /** Free-text suggestions. Queries shorter than 3 characters return nothing. */
  suggest(query: string): Promise<GeocodeResult[]>;
  /**
   * Best coordinate for separate street, city, state, and postal fields.
   * A street that isn't on the map falls back to the city instead of failing
   * the whole address.
   */
  locate(address: AddressQuery): Promise<GeocodeResult | null>;
}

/** Used when geocoding is switched off — addresses simply keep no coordinates. */
class NoopGeocoder implements Geocoder {
  async suggest(): Promise<GeocodeResult[]> {
    return [];
  }

  async locate(): Promise<GeocodeResult | null> {
    return null;
  }
}

interface NominatimPlace {
  place_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
}

interface SearchParams {
  q?: string;
  street?: string;
  city?: string;
  state?: string;
  postalcode?: string;
  country?: string;
  limit: number;
}

function clean(value?: string, max = 160) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

/**
 * Ordered lookups. The full address goes first; each later attempt drops the
 * part most likely to be unknown (the street, then the postal code) so a long
 * street line can't hide a city that would have matched on its own.
 * A single free-text query is last, for streets typed without a city.
 */
function locateAttempts(address: AddressQuery): SearchParams[] {
  const street = clean(address.street);
  const city = clean(address.city);
  const state = clean(address.state);
  const postalcode = clean(address.postalCode);
  const country = clean(address.country);
  const seen = new Set<string>();
  const attempts: SearchParams[] = [];

  const push = (params: Omit<SearchParams, 'limit'>) => {
    const filled = Object.entries(params).filter((entry) => entry[1]);
    if (filled.length === 0) return;
    const key = JSON.stringify(Object.fromEntries(filled));
    if (seen.has(key)) return;
    seen.add(key);
    attempts.push({ ...params, limit: 1 });
  };

  push({ street, city, state, postalcode, country });
  if (street) push({ city, state, postalcode, country });
  if ((street || postalcode) && city) push({ city, state, country });

  const parts = [street, city, state, postalcode, country].filter(Boolean);
  if (parts.length > 1 || (street && !city)) {
    push({ q: parts.join(', ') });
  }

  return attempts;
}

function samePlace(left?: string, right?: string) {
  return Boolean(left && right && left.trim().toLowerCase() === right.trim().toLowerCase());
}

/** Larger areas first. "Karachi Division" and "Lahore District" both name the city. */
const ADMIN_SUFFIXES = ['division', 'district', 'tehsil', 'cantonment'] as const;

/** Strips a trailing admin word. "Lahore Cantonment Tehsil" becomes "Lahore". */
function cityFromAdminLabel(value?: string) {
  let current = value?.trim();
  if (!current) return undefined;
  let stripped = false;
  let changed = true;
  while (changed) {
    changed = false;
    const lower = current.toLowerCase();
    for (const suffix of ADMIN_SUFFIXES) {
      const tail = ` ${suffix}`;
      if (!lower.endsWith(tail)) continue;
      current = current.slice(0, -tail.length).trim();
      stripped = true;
      changed = true;
      break;
    }
  }
  return stripped && current ? current : undefined;
}

/**
 * The city a person would write. An explicit city wins. A label such as
 * "Karachi Division" or "Lahore District" is reduced to the city. A village
 * inside that city, such as Charr, is not used once a real city is known.
 */
function cityName(raw?: Record<string, string>) {
  if (!raw) return undefined;
  const explicit = raw.city?.trim();
  if (explicit && !cityFromAdminLabel(explicit)) return explicit;
  const fromExplicit = cityFromAdminLabel(explicit);
  if (fromExplicit) return fromExplicit;

  let best: { name: string; rank: number } | undefined;
  for (const key of ['county', 'state_district', 'subdistrict', 'city_district']) {
    const name = cityFromAdminLabel(raw[key]);
    if (!name) continue;
    const label = raw[key]?.toLowerCase() ?? '';
    const rank = ADMIN_SUFFIXES.findIndex((suffix) => label.endsWith(` ${suffix}`));
    if (!best || rank < best.rank) best = { name, rank };
  }
  if (best) return best.name;

  return raw.town?.trim() || raw.municipality?.trim() || raw.village?.trim() || raw.hamlet?.trim() || undefined;
}

/**
 * Street is house number and road. A neighbourhood or other place with no
 * road uses its short name. The full comma-separated search label is never
 * the street.
 */
function addressParts(raw?: Record<string, string>, placeName?: string): GeocodeAddressParts | undefined {
  const road = raw?.road || raw?.pedestrian || raw?.footway;
  const street = [raw?.house_number, road].filter(Boolean).join(' ').trim();
  const city = cityName(raw);
  const area = raw?.neighbourhood || raw?.quarter || raw?.suburb || raw?.residential;
  const shortName = placeName?.trim();
  const namedPlace =
    shortName && !shortName.includes(',') && !samePlace(shortName, city) ? shortName : undefined;
  const areaPlace = !shortName && area && !samePlace(area, city) ? area : undefined;
  const address: GeocodeAddressParts = {
    line1: street || namedPlace || areaPlace || undefined,
    city,
    state: raw?.state || undefined,
    postalCode: raw?.postcode || undefined,
    country: raw?.country || undefined,
  };
  return Object.values(address).some(Boolean) ? address : undefined;
}

/**
 * OpenStreetMap's free geocoder. Its usage policy caps callers at one request
 * per second and requires an identifying User-Agent, so calls are serialised
 * through a queue rather than fired in parallel.
 */
class NominatimGeocoder implements Geocoder {
  private readonly endpoint = 'https://nominatim.openstreetmap.org/search';
  private chain: Promise<unknown> = Promise.resolve();
  private lastCallAt = 0;

  constructor(
    private readonly userAgent: string,
    private readonly timeoutMs: number,
  ) {}

  async suggest(query: string): Promise<GeocodeResult[]> {
    const q = clean(query, 200);
    if (!q || q.length < 3) return [];
    return this.enqueue(() => this.request({ q, limit: 5 }));
  }

  async locate(address: AddressQuery): Promise<GeocodeResult | null> {
    for (const attempt of locateAttempts(address)) {
      const hits = await this.enqueue(() => this.request(attempt));
      if (hits[0]) return hits[0];
    }
    return null;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const waitMs = Math.max(0, 1100 - (Date.now() - this.lastCallAt));
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
      this.lastCallAt = Date.now();
      return task();
    });

    // Keep the queue alive even when one lookup fails.
    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async request(params: SearchParams): Promise<GeocodeResult[]> {
    const search = new URLSearchParams({ format: 'jsonv2', addressdetails: '1' });
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === '') continue;
      search.set(key, String(value));
    }

    const response = await fetch(`${this.endpoint}?${search.toString()}`, {
      headers: {
        'User-Agent': this.userAgent,
        Accept: 'application/json',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) return [];

    const payload = (await response.json()) as NominatimPlace[];
    if (!Array.isArray(payload)) return [];

    return payload.flatMap((hit) => {
      const lat = Number(hit.lat);
      const lng = Number(hit.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
      const label = hit.display_name?.trim() || '';
      const placeName = hit.name?.trim();
      const address = addressParts(hit.address, placeName);
      const name = placeName || address?.line1 || address?.city || label.split(',')[0] || label;
      if (!label && !name) return [];
      return [
        {
          lat,
          lng,
          label: label || name,
          name,
          placeId: String(hit.place_id ?? `${lat},${lng}`),
          source: 'nominatim' as const,
          address,
        },
      ];
    });
  }
}

function build(): Geocoder {
  if (env.GEOCODER_PROVIDER === 'nominatim') {
    return new NominatimGeocoder(env.GEOCODER_USER_AGENT, env.GEOCODER_TIMEOUT_MS);
  }
  return new NoopGeocoder();
}

export const geocoder: Geocoder = build();

export const geocodingEnabled = env.GEOCODER_PROVIDER !== 'none';
