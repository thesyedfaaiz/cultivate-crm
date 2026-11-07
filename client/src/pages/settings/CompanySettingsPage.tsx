import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Alert,
  Button,
  Field,
  Input,
  LoadingState,
  PageHeader,
  Panel,
  Row,
  Stack,
  crumb,
} from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { useAuthStore } from '../../store/authStore'

interface OrganizationDetails {
  _id: string
  name: string
  legalName?: string
  timezone?: string
  currency?: string
  primaryEmail?: string
  primaryPhone?: string
  website?: string
  slug: string
}

export function CompanySettingsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canUpdate = hasPermission('org.update')
  const [org, setOrg] = useState<OrganizationDetails | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void api
      .get<{ success: boolean; data: OrganizationDetails }>('/organization')
      .then((response) => setOrg(response.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!org) return
    setError('')
    setMessage('')
    try {
      const { data } = await api.patch<{ success: boolean; data: OrganizationDetails }>(
        '/organization',
        {
          name: org.name,
          legalName: org.legalName,
          timezone: org.timezone,
          currency: org.currency,
          primaryEmail: org.primaryEmail,
          primaryPhone: org.primaryPhone,
          website: org.website || '',
        },
      )
      setOrg(data.data)
      setMessage('Company profile saved.')
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  if (loading) return <LoadingState label="Loading company…" />
  if (!org) return <Alert variant="error">{error || 'Unable to load company'}</Alert>

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Company')]}
        title="Company"
        description="Tenant profile shared across every location and module."
        actions={
          canUpdate ? (
            <Button type="submit" form="company-form">
              Save company
            </Button>
          ) : null
        }
      />
      <form id="company-form" onSubmit={onSubmit}>
        <Panel>
          <Stack>
            {error ? <Alert variant="error">{error}</Alert> : null}
            {message ? <Alert variant="success">{message}</Alert> : null}
            <Row>
              <Field label="Company name" htmlFor="name">
                <Input
                  id="name"
                  value={org.name}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, name: event.target.value })}
                />
              </Field>
              <Field label="Slug" htmlFor="slug">
                <Input id="slug" value={org.slug} disabled />
              </Field>
            </Row>
            <Row>
              <Field label="Legal name" htmlFor="legalName">
                <Input
                  id="legalName"
                  value={org.legalName ?? ''}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, legalName: event.target.value })}
                />
              </Field>
              <Field label="Currency" htmlFor="currency">
                <Input
                  id="currency"
                  value={org.currency ?? 'USD'}
                  disabled={!canUpdate}
                  onChange={(event) =>
                    setOrg({ ...org, currency: event.target.value.toUpperCase() })
                  }
                />
              </Field>
            </Row>
            <Row>
              <Field label="Timezone" htmlFor="timezone">
                <Input
                  id="timezone"
                  value={org.timezone ?? ''}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, timezone: event.target.value })}
                />
              </Field>
              <Field label="Primary email" htmlFor="primaryEmail">
                <Input
                  id="primaryEmail"
                  type="email"
                  value={org.primaryEmail ?? ''}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, primaryEmail: event.target.value })}
                />
              </Field>
            </Row>
            <Row>
              <Field label="Primary phone" htmlFor="primaryPhone">
                <Input
                  id="primaryPhone"
                  value={org.primaryPhone ?? ''}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, primaryPhone: event.target.value })}
                />
              </Field>
              <Field label="Website" htmlFor="website">
                <Input
                  id="website"
                  value={org.website ?? ''}
                  disabled={!canUpdate}
                  onChange={(event) => setOrg({ ...org, website: event.target.value })}
                />
              </Field>
            </Row>
          </Stack>
        </Panel>
      </form>
    </Stack>
  )
}
