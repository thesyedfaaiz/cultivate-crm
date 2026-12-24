import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Lock, Phone, User } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Alert, Button, Field, Input, Row, Stack } from '../../components/ui'
import { AuthFooterLink, AuthLayout } from '../../layouts/AuthLayout'
import { api, getErrorMessage } from '../../lib/api'
import { formatPhone, storedPhone } from '../../lib/phone'
import { useAuthStore } from '../../store/authStore'
import type { SessionPayload } from '../../types/auth'

export function AcceptInvitePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const applySession = useAuthStore((state) => state.applySession)
  const token = params.get('token') ?? ''
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    password: '',
    phone: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const { data } = await api.post<{ success: boolean; data: SessionPayload }>(
        '/auth/accept-invite',
        { token, ...form, phone: storedPhone(form.phone) },
      )
      applySession(data.data)
      navigate(data.data.membership.memberKind === 'client' ? '/portal' : '/app')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      maxWidth="lg"
      title="Accept invite"
      subtitle="Create your access to the company you were invited to. If you already have an account, enter its current password."
      footer={<AuthFooterLink prompt="Already joined?" to="/login" label="Sign in" />}
    >
      <form onSubmit={onSubmit}>
        <Stack className="gap-3.5">
          {error ? <Alert variant="error">{error}</Alert> : null}
          <Row>
            <Field label="First name" htmlFor="firstName" requiredMark>
              <Input
                id="firstName"
                required
                value={form.firstName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, firstName: event.target.value }))
                }
                leadingIcon={<User className="size-4" />}
              />
            </Field>
            <Field label="Last name" htmlFor="lastName" requiredMark>
              <Input
                id="lastName"
                required
                value={form.lastName}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lastName: event.target.value }))
                }
              />
            </Field>
          </Row>
          <Field label="Password" htmlFor="password" requiredMark>
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={form.password}
              onChange={(event) =>
                setForm((current) => ({ ...current, password: event.target.value }))
              }
              leadingIcon={<Lock className="size-4" />}
              trailingIcon={
                <button
                  type="button"
                  className="text-muted hover:text-ink"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              }
            />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <Input
              id="phone"
              value={form.phone}
              onChange={(event) =>
                setForm((current) => ({ ...current, phone: event.target.value }))
              }
              onBlur={() =>
                setForm((current) => ({ ...current, phone: formatPhone(current.phone) }))
              }
              leadingIcon={<Phone className="size-4" />}
            />
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={loading || !token}>
            {loading ? 'Joining…' : 'Join company'}
            <ArrowRight className="size-4" />
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  )
}
