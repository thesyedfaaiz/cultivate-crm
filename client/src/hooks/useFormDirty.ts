import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Tracks whether the current form snapshot differs from the last saved baseline.
 * Save buttons stay dim until the user edits something after load/save.
 */
export function useFormDirty<T>(value: T) {
  const baselineRef = useRef<string | null>(null)
  const [dirty, setDirty] = useState(false)

  const syncBaseline = useCallback((next: T) => {
    baselineRef.current = JSON.stringify(next)
    setDirty(false)
  }, [])

  useEffect(() => {
    if (baselineRef.current === null) return
    setDirty(JSON.stringify(value) !== baselineRef.current)
  }, [value])

  return { dirty, syncBaseline }
}
