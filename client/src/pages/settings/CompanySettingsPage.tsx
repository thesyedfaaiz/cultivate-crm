import { Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Building2,
  Check,
  Clock,
  DollarSign,
  Eye,
  Globe,
  Hash,
  ImagePlus,
  Mail,
  MapPin,
  Percent,
  Phone,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { CompanyNameMark } from '../../components/brand/CompanyNameMark'
import {
  Alert,
  Button,
  Field,
  Input,
  MapPicker,
  Modal,
  PageHeader,
  Panel,
  PanelSkeleton,
  Row,
  Stack,
  Tabs,
  crumb,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { mediaUrl } from '../../lib/media'
import { organizationService } from '../../services'
import type { GeocodeHit } from '../../services/organization.types'
import { useAuthStore } from '../../store/authStore'
import type { OrganizationDetails } from '../../types/auth'
import { addressLatLng, type ClientAddress } from '../../types/client'

const LOGO_TYPES = ['image/png', 'image/jpeg']
const LOGO_LIMIT = 2 * 1024 * 1024

const pageTabs = [
  { id: 'company', label: 'Company', icon: <Building2 className="size-4" /> },
  { id: 'office', label: 'Office', icon: <MapPin className="size-4" /> },
  { id: 'logo', label: 'Logo', icon: <ImagePlus className="size-4" /> },
  { id: 'calculator', label: 'Calculator', icon: <Percent className="size-4" /> },
]

export function CompanySettingsPage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const canUpdate = hasPermission('org.update')
  const patchOrganization = useAuthStore((state) => state.patchOrganization)
  const [org, setOrg] = useState<OrganizationDetails | null>(null)
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const [pinCleared, setPinCleared] = useState(false)
  const [tab, setTab] = useState('company')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [logoBusy, setLogoBusy] = useState(false)
  const [viewOpen, setViewOpen] = useState(false)
  const [removeOpen, setRemoveOpen] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    setLoading(true)
    try {
      adopt(await organizationService.get())
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  function adopt(next: OrganizationDetails) {
    setOrg(next)
    setPin(addressLatLng(next.address))
    setPinCleared(false)
    patchOrganization({ name: next.name, logoUrl: next.logoUrl ?? null })
  }

  function setAddress(patch: Partial<ClientAddress>) {
    setOrg((current) =>
      current ? { ...current, address: { ...current.address, ...patch } } : current,
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!org || logoBusy) return
    setError('')
    setMessage('')
    try {
      const updated = await organizationService.update({
        name: org.name,
        legalName: org.legalName,
        timezone: org.timezone,
        currency: org.currency,
        primaryEmail: org.primaryEmail,
        primaryPhone: org.primaryPhone,
        website: org.website || '',
        address: {
          line1: org.address?.line1,
          line2: org.address?.line2,
          city: org.address?.city,
          state: org.address?.state,
          postalCode: org.address?.postalCode,
          country: org.address?.country || 'US',
          ...(pin ? { lat: pin.lat, lng: pin.lng } : pinCleared ? { lat: null, lng: null } : {}),
        },
        settings: {
          rateStaleDays: Number(org.settings?.rateStaleDays ?? 30),
          defaultWastagePercent: Number(org.settings?.defaultWastagePercent ?? 0),
          taxPercent: Number(org.settings?.taxPercent ?? 8),
          minMarginPercent: Number(org.settings?.minMarginPercent ?? 30),
        },
      })
      adopt(updated)
      setMessage('Company profile saved.')
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  async function onLogo(file: File | undefined) {
    if (!file || !org) return
    setError('')
    setMessage('')
    if (!LOGO_TYPES.includes(file.type)) {
      setError('Upload a PNG or JPEG logo.')
      setTab('logo')
      return
    }
    if (file.size > LOGO_LIMIT) {
      setError('Logo must be 2 MB or smaller.')
      setTab('logo')
      return
    }
    setLogoBusy(true)
    try {
      const updated = await organizationService.uploadLogo(file)
      setOrg({ ...org, logoUrl: updated.logoUrl })
      patchOrganization({ logoUrl: updated.logoUrl ?? null })
      setMessage(org.logoUrl ? 'Logo replaced.' : 'Logo uploaded.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLogoBusy(false)
      if (logoInput.current) logoInput.current.value = ''
    }
  }

  async function onRemoveLogo() {
    if (!org?.logoUrl) return
    setError('')
    setMessage('')
    setLogoBusy(true)
    try {
      await organizationService.removeLogo()
      setOrg({ ...org, logoUrl: null })
      patchOrganization({ logoUrl: null })
      setRemoveOpen(false)
      setViewOpen(false)
      setMessage('Logo removed. The company name is shown in its place.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLogoBusy(false)
    }
  }

  if (loading && !org) {
    return (
      <Stack className="gap-5" aria-busy="true">
        <PageHeader
          breadcrumbs={[crumb.admin, crumb.here('Company')]}
          icon={<Building2 className="size-5" />}
          title="Company"
          description="Loading…"
          refreshing
        />
        <PanelSkeleton lines={6} />
        <PanelSkeleton lines={3} />
      </Stack>
    )
  }
  if (!org) return <Alert variant="error">{error || 'Unable to load company'}</Alert>

  const hasLogo = Boolean(org.logoUrl)
  const logoSrc = mediaUrl(org.logoUrl)

  return (
    <Stack className="cultivate-reveal gap-5">
      <PageHeader
        breadcrumbs={[crumb.admin, crumb.here('Company')]}
        icon={<Building2 className="size-5" />}
        title="Company"
        description="Profile, office, logo, and quote defaults for this company."
        onRefresh={() => void load()}
        refreshing={loading}
        actions={
          canUpdate ? (
            <Button
              type="submit"
              form="company-form"
              disabled={logoBusy}
              icon={<Check className="size-4" />}
            >
              Save company
            </Button>
          ) : null
        }
      />

      <form id="company-form" onSubmit={onSubmit}>
        <Stack className="gap-4">
          {error ? <Alert variant="error">{error}</Alert> : null}
          {message ? <Alert variant="success">{message}</Alert> : null}

          <Tabs items={pageTabs} value={tab} onChange={setTab} />

          {tab === 'company' ? (
            <Panel>
              <Stack>
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <Building2 className="size-5 text-forest-700 dark:text-forest-300" />
                    Company
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    The name and contact details printed on quotes and shown across the workspace.
                  </p>
                </div>
                <Row>
                  <Field label="Company name" htmlFor="name">
                    <Input
                      leadingIcon={<Building2 className="size-4" />}
                      id="name"
                      value={org.name}
                      disabled={!canUpdate}
                      onChange={(event) => setOrg({ ...org, name: event.target.value })}
                    />
                  </Field>
                  <Field label="Legal name" htmlFor="legalName">
                    <Input
                      leadingIcon={<Building2 className="size-4" />}
                      id="legalName"
                      value={org.legalName ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setOrg({ ...org, legalName: event.target.value })}
                    />
                  </Field>
                </Row>
                <Row>
                  <Field label="Slug" htmlFor="slug" hint="Assigned when the company was created.">
                    <Input
                      id="slug"
                      leadingIcon={<Hash className="size-4" />}
                      value={org.slug}
                      disabled
                    />
                  </Field>
                  <Field label="Currency" htmlFor="currency">
                    <Input
                      leadingIcon={<DollarSign className="size-4" />}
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
                      leadingIcon={<Clock className="size-4" />}
                      id="timezone"
                      value={org.timezone ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setOrg({ ...org, timezone: event.target.value })}
                    />
                  </Field>
                  <Field label="Primary email" htmlFor="primaryEmail">
                    <Input
                      leadingIcon={<Mail className="size-4" />}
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
                      leadingIcon={<Phone className="size-4" />}
                      id="primaryPhone"
                      value={org.primaryPhone ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setOrg({ ...org, primaryPhone: event.target.value })}
                    />
                  </Field>
                  <Field label="Website" htmlFor="website">
                    <Input
                      leadingIcon={<Globe className="size-4" />}
                      id="website"
                      value={org.website ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setOrg({ ...org, website: event.target.value })}
                    />
                  </Field>
                </Row>
              </Stack>
            </Panel>
          ) : null}

          {tab === 'office' ? (
            <Panel>
              <Stack>
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <MapPin className="size-5 text-forest-700 dark:text-forest-300" />
                    Office
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    This address prints under the company name on the quote. A job site stays on
                    the quote location.
                  </p>
                </div>
                <Field label="Street address" htmlFor="office-line1">
                  <Input
                    leadingIcon={<MapPin className="size-4" />}
                    id="office-line1"
                    value={org.address?.line1 ?? ''}
                    disabled={!canUpdate}
                    onChange={(event) => setAddress({ line1: event.target.value })}
                  />
                </Field>
                <Field label="Suite or unit" htmlFor="office-line2">
                  <Input
                    leadingIcon={<MapPin className="size-4" />}
                    id="office-line2"
                    value={org.address?.line2 ?? ''}
                    disabled={!canUpdate}
                    onChange={(event) => setAddress({ line2: event.target.value })}
                  />
                </Field>
                <Row>
                  <Field label="City" htmlFor="office-city">
                    <Input
                      leadingIcon={<MapPin className="size-4" />}
                      id="office-city"
                      value={org.address?.city ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setAddress({ city: event.target.value })}
                    />
                  </Field>
                  <Field label="State" htmlFor="office-state">
                    <Input
                      leadingIcon={<MapPin className="size-4" />}
                      id="office-state"
                      value={org.address?.state ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setAddress({ state: event.target.value })}
                    />
                  </Field>
                </Row>
                <Row>
                  <Field label="Postal code" htmlFor="office-postal">
                    <Input
                      leadingIcon={<MapPin className="size-4" />}
                      id="office-postal"
                      value={org.address?.postalCode ?? ''}
                      disabled={!canUpdate}
                      onChange={(event) => setAddress({ postalCode: event.target.value })}
                    />
                  </Field>
                  <Field label="Country" htmlFor="office-country">
                    <Input
                      leadingIcon={<Globe className="size-4" />}
                      id="office-country"
                      value={org.address?.country ?? 'US'}
                      disabled={!canUpdate}
                      onChange={(event) => setAddress({ country: event.target.value })}
                    />
                  </Field>
                </Row>
                <Field
                  label="Map"
                  htmlFor="office-map"
                  hint="Search for the office, or drop a pin. Save company to keep the address."
                >
                  <Suspense
                    fallback={
                      <div className="h-64 animate-pulse rounded-[18px] border border-line/70 bg-cream-200/50 dark:border-white/10 dark:bg-white/5" />
                    }
                  >
                    <MapPicker
                      value={pin}
                      address={{
                        street: org.address?.line1,
                        city: org.address?.city,
                        state: org.address?.state,
                      }}
                      onSelect={(hit: GeocodeHit) => {
                        const address = hit.address
                        setAddress({
                          line1: address?.line1 || org.address?.line1,
                          city: address?.city || org.address?.city,
                          state: address?.state || org.address?.state,
                          postalCode: address?.postalCode || org.address?.postalCode,
                          country: address?.country || org.address?.country || 'US',
                        })
                        setPin({ lat: hit.lat, lng: hit.lng })
                        setPinCleared(false)
                      }}
                      onChange={(point) => {
                        setPin(point)
                        setPinCleared(point == null)
                      }}
                    />
                  </Suspense>
                </Field>
              </Stack>
            </Panel>
          ) : null}

          {tab === 'logo' ? (
            <Panel>
              <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
                <div className="flex h-48 items-center justify-center rounded-2xl border border-line/70 bg-white px-6 dark:border-white/10 dark:bg-white/5">
                  {logoSrc ? (
                    <img
                      src={logoSrc}
                      alt={org.name || 'Company logo'}
                      className="max-h-28 w-auto max-w-full object-contain"
                    />
                  ) : (
                    <CompanyNameMark
                      name={org.name}
                      className="max-w-full overflow-visible text-center text-xl whitespace-normal text-forest-800"
                    />
                  )}
                </div>
                <Stack>
                  <div>
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      <ImagePlus className="size-5 text-forest-700 dark:text-forest-300" />
                      Logo
                    </h2>
                    <p className="mt-1 text-sm text-muted">
                      {hasLogo
                        ? 'This logo is on the sidebar, the browser icon, and the quote PDF.'
                        : 'No logo yet. The company name is shown until you upload one. The browser tab uses its own icon.'}
                    </p>
                  </div>
                  <input
                    ref={logoInput}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    onChange={(event) => void onLogo(event.target.files?.[0])}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      icon={<Eye className="size-4" />}
                      onClick={() => setViewOpen(true)}
                    >
                      View
                    </Button>
                    {canUpdate ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={logoBusy}
                        icon={
                          hasLogo ? (
                            <RefreshCw className="size-4" />
                          ) : (
                            <ImagePlus className="size-4" />
                          )
                        }
                        onClick={() => logoInput.current?.click()}
                      >
                        {logoBusy ? 'Updating…' : hasLogo ? 'Replace' : 'Upload'}
                      </Button>
                    ) : null}
                    {canUpdate && hasLogo ? (
                      <Button
                        type="button"
                        variant="danger"
                        disabled={logoBusy}
                        icon={<Trash2 className="size-4" />}
                        onClick={() => setRemoveOpen(true)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-sm text-muted">PNG or JPEG, up to 2 MB. Logo changes apply immediately.</p>
                </Stack>
              </div>
            </Panel>
          ) : null}

          {tab === 'calculator' ? (
            <Panel>
              <Stack>
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <Percent className="size-5 text-forest-700 dark:text-forest-300" />
                    Calculator
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    Tax and wastage defaults for new quotes, the minimum margin before a line is flagged Low, and when a
                    vendor rate counts as old.
                  </p>
                </div>
                <Row>
                  <Field
                    className="sm:col-span-2"
                    label="Default tax %"
                    htmlFor="default-tax-percent"
                    hint="Fills the tax on a new quote. A quote can still use a different rate, and saving a quote does not change this."
                  >
                    <Input
                      leadingIcon={<Percent className="size-4" />}
                      id="default-tax-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      disabled={!canUpdate}
                      value={org.settings?.taxPercent ?? 8}
                      onChange={(event) =>
                        setOrg({
                          ...org,
                          settings: {
                            ...org.settings,
                            taxPercent: Number(event.target.value || 0),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Minimum margin %"
                    htmlFor="min-margin-percent"
                    hint="Quote lines below this profit % show a Low flag and may need approval."
                  >
                    <Input
                      leadingIcon={<Percent className="size-4" />}
                      id="min-margin-percent"
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      disabled={!canUpdate}
                      value={org.settings?.minMarginPercent ?? 30}
                      onChange={(event) =>
                        setOrg({
                          ...org,
                          settings: {
                            ...org.settings,
                            minMarginPercent: Number(event.target.value || 0),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Default wastage %"
                    htmlFor="default-wastage"
                    hint="Fills a new recipe row. Wastage only increases quantity."
                  >
                    <Input
                      leadingIcon={<Percent className="size-4" />}
                      id="default-wastage"
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      disabled={!canUpdate}
                      value={org.settings?.defaultWastagePercent ?? 0}
                      onChange={(event) =>
                        setOrg({
                          ...org,
                          settings: {
                            ...org.settings,
                            defaultWastagePercent: Number(event.target.value || 0),
                          },
                        })
                      }
                    />
                  </Field>
                  <Field
                    label="Rate goes stale after (days)"
                    htmlFor="rate-stale-days"
                    hint="A vendor rate older than this shows an old-rate flag on the quote."
                  >
                    <Input
                      leadingIcon={<Clock className="size-4" />}
                      id="rate-stale-days"
                      type="number"
                      min="1"
                      step="1"
                      disabled={!canUpdate}
                      value={org.settings?.rateStaleDays ?? 30}
                      onChange={(event) =>
                        setOrg({
                          ...org,
                          settings: {
                            ...org.settings,
                            rateStaleDays: Number(event.target.value || 30),
                          },
                        })
                      }
                    />
                  </Field>
                </Row>
              </Stack>
            </Panel>
          ) : null}
        </Stack>
      </form>

      <Modal
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        title={org.name}
        description={
          hasLogo
            ? 'The logo currently used for this company.'
            : 'The company name is shown until a logo is uploaded.'
        }
        icon={<Eye className="size-5" />}
        size="lg"
        footer={
          <Button type="button" variant="ghost" onClick={() => setViewOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="flex min-h-56 items-center justify-center rounded-2xl bg-white p-8">
          {logoSrc ? (
            <img src={logoSrc} alt={org.name || 'Company logo'} className="max-h-80 w-auto max-w-full object-contain" />
          ) : (
            <CompanyNameMark
              name={org.name}
              className="max-w-full overflow-visible text-center text-2xl whitespace-normal text-forest-800"
            />
          )}
        </div>
      </Modal>

      <Modal
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title="Remove logo"
        description="The sidebar and quote PDF will show the company name. The browser tab returns to its own icon."
        icon={<Trash2 className="size-5" />}
        footer={
          <>
            <Button type="button" variant="ghost" disabled={logoBusy} onClick={() => setRemoveOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={logoBusy}
              icon={<Trash2 className="size-4" />}
              onClick={() => void onRemoveLogo()}
            >
              {logoBusy ? 'Removing…' : 'Remove logo'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">You can upload another logo at any time.</p>
      </Modal>
    </Stack>
  )
}
