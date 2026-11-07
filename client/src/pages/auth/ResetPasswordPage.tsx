import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Lock } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Input, Stack } from '../../components/ui'
import { AuthFooterLink, AuthLayout } from '../../layouts/AuthLayout'
import { api, getErrorMessage } from '../../lib/api'

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/reset-password', { token, password })
      navigate('/login')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Use at least 8 characters for your new password."
      footer={<AuthFooterLink prompt="All set?" to="/login" label="Back to sign in" />}
    >
      <form onSubmit={onSubmit}>
        <Stack className="gap-3.5">
          {error ? <Alert variant="error">{error}</Alert> : null}
          <Input
            type="password"
            required
            minLength={8}
            placeholder="New password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            leadingIcon={<Lock className="size-4" />}
          />
          <Button type="submit" className="w-full" size="lg" disabled={loading || !token}>
            {loading ? 'Saving…' : 'Update password'}
            <ArrowRight className="size-4" />
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  )
}
