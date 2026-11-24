import { Schema } from 'mongoose';
import { z } from 'zod';

/**
 * Coordinates are stored as GeoJSON so a 2dsphere index can answer proximity
 * questions later ("projects within 25 miles of this branch"). GeoJSON orders
 * coordinates [longitude, latitude] — the reverse of how they are spoken.
 */
const geoPointSchema = new Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true },
  },
  { _id: false },
);

export const GEOCODE_SOURCES = ['manual', 'nominatim', 'mapbox'] as const;
export type GeocodeSource = (typeof GEOCODE_SOURCES)[number];

/**
 * Shared by Client and Location so both sides of the map use one shape.
 * `geo` has no default: an empty coordinates array is rejected by the
 * 2dsphere index, whereas a missing field is simply skipped.
 */
export function createAddressSchema() {
  return new Schema(
    {
      line1: { type: String, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      postalCode: { type: String, trim: true },
      country: { type: String, trim: true, default: 'US' },
      geo: { type: geoPointSchema, default: undefined },
      geocodedAt: { type: Date },
      geocodeSource: { type: String, enum: GEOCODE_SOURCES },
      geocodeLabel: { type: String, trim: true },
    },
    { _id: false },
  );
}

export const addressInputSchema = z.object({
  line1: z.string().max(160).optional(),
  line2: z.string().max(160).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  postalCode: z.string().max(30).optional(),
  country: z.string().max(80).optional(),
  /** Set by the map picker; wins over automatic geocoding. */
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

export type AddressInput = z.infer<typeof addressInputSchema>;

export interface StoredAddress {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  /** Always populated — the schema defaults it, so keep the types aligned. */
  country: string;
  geo?: { type: 'Point'; coordinates: number[] };
  geocodedAt?: Date;
  geocodeSource?: GeocodeSource;
  geocodeLabel?: string;
}

export function toGeoPoint(lat: number, lng: number) {
  return { type: 'Point' as const, coordinates: [lng, lat] };
}

/** Human-readable single line used as the geocoder query. */
export function formatAddressQuery(address?: AddressInput | Partial<StoredAddress>) {
  if (!address) return '';
  return [address.line1, address.city, address.state, address.postalCode, address.country]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

/** True when the text of an address changed enough to need re-geocoding. */
export function addressTextChanged(next?: AddressInput, previous?: Partial<StoredAddress>) {
  return formatAddressQuery(next) !== formatAddressQuery(previous);
}
