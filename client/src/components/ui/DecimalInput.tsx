import { useState, type FocusEvent } from 'react'
import { decimalFieldText, decimalFromText } from '../../lib/decimalField'
import { Input, type InputProps } from './Input'

/** A decimal box that shows what was typed. The value passed upward is the plain number. */
export function DecimalInput({
  value,
  onValueChange,
  allowNegative = false,
  onFocus,
  onBlur,
  ...props
}: Omit<InputProps, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  value: number
  onValueChange: (value: number) => void
  allowNegative?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (Number.isFinite(value) ? String(value) : '')

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={shown}
      onFocus={(event: FocusEvent<HTMLInputElement>) => {
        setDraft(Number.isFinite(value) ? String(value) : '')
        onFocus?.(event)
      }}
      onBlur={(event: FocusEvent<HTMLInputElement>) => {
        setDraft(null)
        onBlur?.(event)
      }}
      onChange={(event) => {
        const text = decimalFieldText(event.target.value, allowNegative)
        setDraft(text)
        onValueChange(decimalFromText(text))
      }}
    />
  )
}
