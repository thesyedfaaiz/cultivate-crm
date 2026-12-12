/**
 * Display form for phone numbers. Ten-digit US numbers, with or without a
 * leading 1, become (818) 555-0142. Anything else is left as typed so
 * international numbers are not rewritten. Keep this in step with
 * client/src/lib/phone.ts.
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

/**
 * Matches 8185550142, 1-818-555-0142, and (818) 555-0142 against each other.
 * A leading US country code is dropped the same way formatPhone drops it,
 * so a search for 18185550142 still finds (818) 555-0142.
 */
export function phoneDigitPattern(term: string): string | null {
  let digits = term.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (digits.length < 3) return null
  return digits.split('').join('\\D*')
}
