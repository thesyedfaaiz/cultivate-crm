import { useCallback, useMemo, useState } from 'react'
import {
  formatApiErrorMessage,
  getFieldError,
  parseApiError,
  type ParsedApiError,
} from '../lib/apiError'

export type UseFormErrorsOptions = {
  /**
   * Map local UI field names → API field path(s).
   * Example: `{ fileUrl: 'contractFileUrl' }` so `errorFor('fileUrl')` reads API `contractFileUrl`.
   */
  aliases?: Record<string, string | string[]>
}

function resolveCandidates(
  name: string,
  aliases?: Record<string, string | string[]>,
): string[] {
  const mapped = aliases?.[name]
  if (!mapped) return [name]
  return [name, ...(Array.isArray(mapped) ? mapped : [mapped])]
}

/**
 * Shared form validation state for page + modal submits.
 * - `capture(err)` parses Cultivate VALIDATION_ERROR payloads
 * - `errorFor('field')` binds inline Field errors
 * - `clearField('field')` on input change
 */
export function useFormErrors(options: UseFormErrorsOptions = {}) {
  const { aliases } = options
  const [formError, setFormError] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const [parsed, setParsed] = useState<ParsedApiError | null>(null)

  const clear = useCallback(() => {
    setFormError('')
    setFields({})
    setParsed(null)
  }, [])

  const clearField = useCallback(
    (...names: string[]) => {
      setFields((current) => {
        const next = { ...current }
        for (const name of names) {
          for (const key of resolveCandidates(name, aliases)) {
            delete next[key]
          }
          delete next[name]
        }
        return next
      })
    },
    [aliases],
  )

  const capture = useCallback(
    (error: unknown, fallback = 'Something went wrong') => {
      const next = parseApiError(error, fallback)
      setParsed(next)
      setFields(next.fields)

      if (next.isValidationError) {
        if (next.formErrors.length > 0) {
          setFormError(next.formErrors.join(' '))
        } else if (Object.keys(next.fields).length > 0) {
          setFormError('Please fix the highlighted fields.')
        } else {
          setFormError(next.message || fallback)
        }
        return next
      }

      setFormError(formatApiErrorMessage(error, fallback))
      return next
    },
    [],
  )

  const errorFor = useCallback(
    (...names: string[]) => {
      const candidates = names.flatMap((name) => resolveCandidates(name, aliases))
      return getFieldError(fields, ...candidates)
    },
    [aliases, fields],
  )

  const hasErrors = useMemo(
    () => Boolean(formError) || Object.keys(fields).length > 0,
    [formError, fields],
  )

  return {
    formError,
    fields,
    parsed,
    hasErrors,
    setFormError,
    clear,
    clearField,
    capture,
    errorFor,
  }
}
