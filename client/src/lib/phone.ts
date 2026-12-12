/**
 * Display form for phone numbers. Ten-digit US numbers, with or without a
 * leading 1, become (818) 555-0142. Anything else is left as typed so
 * international numbers are not rewritten. Keep this in step with
 * server/src/shared/phone.ts.
 */
export function formatPhone(value: string | undefined | null): string {
  const raw = (value ?? '').trim()
  if (!raw) return ''
  const digits = raw.replace(/\D/g, '')
  const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if (national.length === 10) {
    return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`
  }
  return raw
}

export function storedPhone(value: string | undefined | null): string | undefined {
  const formatted = formatPhone(value)
  return formatted || undefined
}
