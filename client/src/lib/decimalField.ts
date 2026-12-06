/** Typed decimal text. A leading 0 in front of other digits is removed. "0." and "0.5" stay. */
export function decimalFieldText(raw: string, allowNegative = false) {
  const negative = allowNegative && raw.trim().startsWith('-')
  const cleaned = raw.replace(/[^\d.]/g, '')
  if (!cleaned) return negative ? '-' : ''
  const dot = cleaned.indexOf('.')
  const whole = dot === -1 ? cleaned : cleaned.slice(0, dot)
  const fraction = dot === -1 ? '' : cleaned.slice(dot + 1).replace(/\./g, '')
  const digits = whole.replace(/^0+(?=\d)/, '')
  const body = dot === -1 ? digits : `${digits || '0'}.${fraction}`
  if (!body) return negative ? '-' : ''
  return negative ? `-${body}` : body
}

/** The number used in quote math. An unfinished value such as "0." or "-" counts as 0. */
export function decimalFromText(text: string) {
  if (!text || text === '-' || text === '.' || text === '-.' || text === '0.' || text === '-0.') return 0
  const value = Number(text)
  return Number.isFinite(value) ? value : 0
}
