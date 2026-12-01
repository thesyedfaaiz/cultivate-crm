/**
 * Client-facing Scope column text for quotes/PDFs.
 * Catalog descriptions like "Client unit: Project." must not appear as-is.
 */
export function clientFacingScope(line: {
  quantity?: number | null;
  unit?: string | null;
  clientScope?: string | null;
  description?: string | null;
  kind?: string | null;
}) {
  const unit = String(line.unit || '').trim();
  const qty = Number(line.quantity || 0);

  if (/^project$/i.test(unit)) return 'Project';
  if (unit === 'LS') return 'LS';
  if (line.kind === 'custom' && unit) return unit;
  if (qty > 0 && unit) return `${qty} ${unit}`;

  const raw = String(line.clientScope || line.description || '').trim();
  const match = raw.match(/^Client unit:\s*([^.]+)/i);
  if (match) {
    const token = match[1]!.trim().split('/')[0]!.trim();
    if (/^project$/i.test(token)) return 'Project';
    if (token === 'LS') return 'LS';
    if (qty > 0 && token && !/^project$/i.test(token)) return `${qty} ${token}`;
    return token || raw;
  }
  return raw || '-';
}
