/** A project service plus the partner copied from its quote line, when one was chosen. */
export type ServicePartnerSource = {
  serviceId?: unknown;
  name?: string | null;
  cost?: number | null;
  partnerId?: unknown;
  partnerName?: string | null;
  sortOrder?: number | null;
};

export type QuotePartnerLine = {
  serviceId?: unknown;
  name?: string | null;
  partnerId?: unknown;
  partnerName?: string | null;
};

function idOf(value: unknown) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String((value as { _id: unknown })._id);
  }
  return String(value);
}

/**
 * Fill partnerId on services that were created before the snapshot existed.
 * Lines are consumed in service order so two identical lines keep their own partners.
 */
export function mergeQuotePartners<T extends ServicePartnerSource>(services: T[], lines: QuotePartnerLine[]): T[] {
  const pool = lines.map((line) => ({
    serviceId: idOf(line.serviceId),
    name: line.name ?? '',
    partnerId: idOf(line.partnerId),
    partnerName: line.partnerName ?? '',
    used: false,
  }));

  const consume = (name: string, partnerId?: string) => {
    const exact = pool.findIndex(
      (line) => !line.used && line.name === name && (!partnerId || line.partnerId === partnerId),
    );
    const index =
      exact >= 0 ? exact : pool.findIndex((line) => !line.used && line.name === name);
    if (index >= 0) pool[index]!.used = true;
    return index;
  };

  const order = services
    .map((_, index) => index)
    .sort((a, b) => (services[a]?.sortOrder ?? 0) - (services[b]?.sortOrder ?? 0));
  const next = services.map((service) => ({ ...service }));

  for (const index of order) {
    const service = next[index];
    if (!service) continue;
    const existing = idOf(service.partnerId);
    if (existing) {
      consume(service.name ?? '', existing);
      continue;
    }
    const serviceId = idOf(service.serviceId);
    const match = pool.findIndex(
      (line) =>
        !line.used &&
        line.name === (service.name ?? '') &&
        (!serviceId || !line.serviceId || line.serviceId === serviceId),
    );
    if (match < 0) continue;
    const line = pool[match]!;
    line.used = true;
    if (!line.partnerId) continue;
    next[index] = { ...service, partnerId: line.partnerId, partnerName: line.partnerName };
  }

  return next;
}
