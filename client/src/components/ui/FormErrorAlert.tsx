import { Alert } from './Alert'

/** Top-of-form banner for form-level / summary validation messages. Stays until the form error changes. */
export function FormErrorAlert({
  message,
  className,
}: {
  message?: string | null
  className?: string
}) {
  if (!message) return null
  return (
    <Alert variant="error" persistent className={className}>
      {message}
    </Alert>
  )
}
