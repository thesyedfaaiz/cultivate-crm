import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Mail } from 'lucide-react'
import { Alert, Button, Input, Stack } from '../../components/ui'
import { AuthFooterLink, AuthLayout } from '../../layouts/AuthLayout'
import { api, getErrorMessage } from '../../lib/api'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const { data } = await api.post<{ success: boolean; data: { message: string } }>(
        '/auth/forgot-password',
        { email },
      )
      setMessage(data.data.message)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="We will email a reset link if that account exists."
      footer={<AuthFooterLink prompt="Remembered it?" to="/login" label="Back to sign in" />}
    >
      <form onSubmit={onSubmit}>
        <Stack className="gap-3.5">
          {error ? <Alert variant="error">{error}</Alert> : null}
          {message ? (
            <Alert variant="success" onClose={() => setMessage('')}>
              {message}
            </Alert>
          ) : null}
          <Input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            leadingIcon={<Mail className="size-4" />}
          />
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Sending…' : 'Send reset link'}
            <ArrowRight className="size-4" />
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  )
}
