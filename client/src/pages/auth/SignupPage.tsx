import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Building2, Lock, Mail, MapPin, Phone, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Alert, Button, Field, Input, Row, Stack } from '../../components/ui'
import { AuthFooterLink, AuthLayout } from '../../layouts/AuthLayout'
import { storedPhone, formatPhone } from '../../lib/phone'
import { useAuthStore } from '../../store/authStore'

export function SignupPage() {
  const navigate = useNavigate()
  const signup = useAuthStore((state) => state.signup)
  const loading = useAuthStore((state) => state.loading)
  const error = useAuthStore((state) => state.error)

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    companyName: '',
    locationName: '',
    locationCity: '',
    locationState: '',
  })

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await signup({
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      password: form.password,
      phone: storedPhone(form.phone),
      companyName: form.companyName,
      locations: [
        {
          name: form.locationName,
          city: form.locationCity || undefined,
          state: form.locationState || undefined,
          isPrimary: true,
        },
      ],
    })
    navigate('/app')
  }

  return (
    <AuthLayout
      maxWidth="lg"
      title="Start your company"
      subtitle="Create your workspace, primary location, and Owner account."
      footer={<AuthFooterLink prompt="Already have an account?" to="/login" label="Sign in" />}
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
                onChange={(event) => update('firstName', event.target.value)}
                leadingIcon={<User className="size-4" />}
              />
            </Field>
            <Field label="Last name" htmlFor="lastName" requiredMark>
              <Input
                id="lastName"
                required
                value={form.lastName}
                onChange={(event) => update('lastName', event.target.value)}
              />
            </Field>
          </Row>

          <Row>
            <Field label="Work email" htmlFor="email" requiredMark>
              <Input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                leadingIcon={<Mail className="size-4" />}
              />
            </Field>
            <Field label="Phone" htmlFor="phone">
              <Input
                id="phone"
                type="tel"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                onBlur={() => update('phone', formatPhone(form.phone))}
                leadingIcon={<Phone className="size-4" />}
              />
            </Field>
          </Row>

          <Field label="Password" htmlFor="password" requiredMark>
            <Input
              id="password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              leadingIcon={<Lock className="size-4" />}
            />
          </Field>

          <Row>
            <Field label="Company name" htmlFor="companyName" requiredMark>
              <Input
                id="companyName"
                required
                value={form.companyName}
                onChange={(event) => update('companyName', event.target.value)}
                leadingIcon={<Building2 className="size-4" />}
              />
            </Field>
            <Field label="Primary location" htmlFor="locationName" requiredMark>
              <Input
                id="locationName"
                required
                placeholder="Austin HQ"
                value={form.locationName}
                onChange={(event) => update('locationName', event.target.value)}
                leadingIcon={<MapPin className="size-4" />}
              />
            </Field>
          </Row>

          <Row>
            <Field label="City" htmlFor="locationCity">
              <Input
                id="locationCity"
                value={form.locationCity}
                onChange={(event) => update('locationCity', event.target.value)}
              />
            </Field>
            <Field label="State" htmlFor="locationState">
              <Input
                id="locationState"
                value={form.locationState}
                onChange={(event) => update('locationState', event.target.value)}
              />
            </Field>
          </Row>

          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Creating…' : 'Create company'}
            <ArrowRight className="size-4" />
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  )
}
