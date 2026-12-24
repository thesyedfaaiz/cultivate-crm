import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert, Button, Input, Toggle } from '../../components/ui'
import { AuthLayout } from '../../layouts/AuthLayout'
import { useAuthStore } from '../../store/authStore'

export function LoginPage() {
  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)
  const loading = useAuthStore((state) => state.loading)
  const error = useAuthStore((state) => state.error)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    try {
      await login({ email, password })
      navigate(useAuthStore.getState().membership?.memberKind === 'client' ? '/portal' : '/app')
    } catch {
      // The auth store presents the server error.
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to manage clients, projects and operations"
    >
      <form onSubmit={onSubmit}>
        {error ? <Alert variant="error" className="mb-4">{error}</Alert> : null}

        <div className="space-y-3">
          <Input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            leadingIcon={<Mail className="size-4" />}
          />
          <Input
            type={showPassword ? 'text' : 'password'}
            required
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
        </div>

        <div className="mt-4 mb-5 flex flex-wrap items-center justify-between gap-3">
          <Toggle checked={remember} onChange={setRemember} label="Remember me" size="sm" />
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-gold-700 underline underline-offset-2 dark:text-gold-300"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? 'Signing in…' : 'Log In'}
          <ArrowRight className="size-4" />
        </Button>
      </form>
    </AuthLayout>
  )
}
