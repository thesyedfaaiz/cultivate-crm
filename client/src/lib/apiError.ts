import axios from 'axios'

export type FieldErrorMap = Record<string, string[]>
export type FormErrorList = string[]

export type ParsedApiError = {
  message: string
  code?: string
  status?: number
  fieldErrors: FieldErrorMap
  formErrors: FormErrorList
  isValidationError: boolean
  /** First message for each field — convenient for UI bindings. */
  fields: Record<string, string>
}

type ApiErrorBody = {
  success?: boolean
  error?: {
    code?: string
    message?: string
    details?: {
      formErrors?: unknown
      fieldErrors?: unknown
      [key: string]: unknown
    }
  }
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function normalizeFieldErrors(raw: unknown): FieldErrorMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: FieldErrorMap = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const messages = asStringArray(value)
    if (messages.length) result[key] = messages
  }
  return result
}

function firstMessages(fieldErrors: FieldErrorMap): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages[0]) fields[key] = messages[0]
  }
  return fields
}

/**
 * Parse any thrown value into a stable API error shape.
 * Understands Cultivate VALIDATION_ERROR payloads (`formErrors` + `fieldErrors`).
 */
export function parseApiError(
  error: unknown,
  fallback = 'Something went wrong',
): ParsedApiError {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined
    const apiError = body?.error
    const details = apiError?.details
    const fieldErrors = normalizeFieldErrors(details?.fieldErrors)
    const formErrors = asStringArray(details?.formErrors)
    const code = apiError?.code
    const message = apiError?.message || error.message || fallback

    return {
      message,
      code,
      status: error.response?.status,
      fieldErrors,
      formErrors,
      isValidationError: code === 'VALIDATION_ERROR' || error.response?.status === 400,
      fields: firstMessages(fieldErrors),
    }
  }

  if (error instanceof Error) {
    return {
      message: error.message || fallback,
      fieldErrors: {},
      formErrors: [],
      isValidationError: false,
      fields: {},
    }
  }

  return {
    message: fallback,
    fieldErrors: {},
    formErrors: [],
    isValidationError: false,
    fields: {},
  }
}

/** Human summary for banners / toasts when structured UI is not used. */
export function formatApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong',
): string {
  const parsed = parseApiError(error, fallback)
  if (!parsed.isValidationError) return parsed.message

  const fieldSummaries = Object.entries(parsed.fields).map(
    ([field, message]) => `${humanizeFieldName(field)}: ${message}`,
  )
  const parts = [...parsed.formErrors, ...fieldSummaries].filter(Boolean)
  if (parts.length === 0) return parsed.message
  if (parsed.message && parsed.message !== 'Validation failed') {
    return `${parsed.message}. ${parts.join(' · ')}`
  }
  return parts.join(' · ')
}

export function humanizeFieldName(field: string) {
  const cleaned = field
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[._[\]]+/g, ' ')
    .trim()
  if (!cleaned) return field
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

export function getFieldError(
  fields: Record<string, string>,
  ...candidates: string[]
): string | undefined {
  for (const key of candidates) {
    if (fields[key]) return fields[key]
  }
  return undefined
}
