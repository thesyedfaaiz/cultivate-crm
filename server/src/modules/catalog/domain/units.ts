/** Client-facing sell / service measure units. */
export const SERVICE_UNITS = ['SF', 'LF', 'EA', 'CY', 'HR', 'LS', 'JOB'] as const;

/**
 * Catalog / recipe / vendor buy units. Includes service units plus common
 * landscape supply packaging (ton, bag, roll, etc.).
 */
export const MATERIAL_UNITS = [
  ...SERVICE_UNITS,
  'TON',
  'BAG',
  'ROLL',
  'GAL',
  'BOX',
  'LB',
  'CF',
] as const;

export type ServiceUnit = (typeof SERVICE_UNITS)[number];
export type MaterialUnit = (typeof MATERIAL_UNITS)[number];
