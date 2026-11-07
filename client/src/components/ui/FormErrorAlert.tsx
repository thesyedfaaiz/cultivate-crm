import { Alert } from './Alert'

/** Top-of-form banner for form-level / summary validation messages. */
export function FormErrorAlert({
  message,
  className,
}: {
  message?: string | null
  className?: string
}) {
  if (!message) return null
  return (
    <Alert variant="error" className={className}>
      {message}
    </Alert>
  )
}
