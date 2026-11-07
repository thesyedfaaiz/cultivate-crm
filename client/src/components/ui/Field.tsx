import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { Label } from './Label'

export function Field({
  label,
  htmlFor,
  children,
  className,
  hint,
  error,
  requiredMark,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
  className?: string
  hint?: string
  /** Inline validation message from useFormErrors().errorFor(...) */
  error?: string
  requiredMark?: boolean
}) {
  const describedBy = error ? `${htmlFor || label}-error` : undefined
  const invalid = Boolean(error)

  const enhanced = Children.map(children, (child) => {
    if (!isValidElement(child)) return child
    const element = child as ReactElement<{
      'aria-invalid'?: boolean
      'aria-describedby'?: string
      invalid?: boolean
      className?: string
    }>
    return cloneElement(element, {
      'aria-invalid': invalid || element.props['aria-invalid'],
      'aria-describedby': describedBy || element.props['aria-describedby'],
      invalid: invalid || element.props.invalid,
    })
  })

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} requiredMark={requiredMark}>
        {label}
      </Label>
      {enhanced}
      {error ? (
        <p id={describedBy} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}
