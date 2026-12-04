import { Types } from 'mongoose';

type LocationRef = { _id?: Types.ObjectId | string } | Types.ObjectId | string | null | undefined;

export function locationRefId(value: LocationRef): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value instanceof Types.ObjectId) return String(value);
  if (typeof value === 'object' && '_id' in value && value._id) return String(value._id);
  return '';
}

/** Every branch on a client. Older records only have locationId. */
export function clientLocationIdList(client: {
  locationId?: LocationRef;
  locationIds?: LocationRef[] | null;
}): string[] {
  const listed = (client.locationIds ?? []).map(locationRefId).filter(Boolean);
  const ids = listed.length ? listed : [locationRefId(client.locationId)].filter(Boolean);
  return [...new Set(ids)];
}
