import { Suspense, useRef } from 'react'
import { Cake, FileText, Hash, Mail, MapPin, Phone, Tag, User, Users } from 'lucide-react'
import {
  Field,
  Input,
  MapPicker,
  MultiSelect,
  Row,
  Select,
  Textarea,
} from '../../components/ui'
import type { GeocodeHit } from '../../services/organization.types'
import {
  CLIENT_SOURCE_OPTIONS,
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  type ClientFormValues,
} from '../../types/client'
import type { AuthLocation } from '../../types/auth'
import { formatPhone } from '../../lib/phone'

export function ClientFormFields({
  form,
  locations,
  locationNames,
  onChange,
  errorFor,
  clearField,
}: {
  form: ClientFormValues
  locations: AuthLocation[]
  locationNames?: Record<string, string>
  onChange: (next: ClientFormValues) => void
  errorFor?: (...names: string[]) => string | undefined
  clearField?: (...names: string[]) => void
}) {
  const formRef = useRef(form)
  formRef.current = form
  const locationChoices: AuthLocation[] = [
    ...locations,
    ...form.locationIds
      .filter((id) => !locations.some((location) => location.id === id))
      .map((id) => ({
        id,
        name: locationNames?.[id] || 'Current location',
      })),
  ]

  function update<K extends keyof ClientFormValues>(
    key: K,
    value: ClientFormValues[K],
    alsoClear: string[] = [],
  ) {
    clearField?.(String(key), ...alsoClear)
    onChange({ ...form, [key]: value })
  }

  function err(...names: string[]) {
    return errorFor?.(...names)
  }

  function applySuggestion(hit: GeocodeHit) {
    const current = formRef.current
    const address = hit.address
    clearField?.(
      'addressLine1',
      'address.line1',
      'address',
      'city',
      'address.city',
      'state',
      'address.state',
      'postalCode',
      'address.postalCode',
    )
    onChange({
      ...current,
      addressLine1: address?.line1 || current.addressLine1,
      city: address?.city || current.city,
      state: address?.state || current.state,
      postalCode: address?.postalCode || current.postalCode,
      lat: hit.lat,
      lng: hit.lng,
    })
  }

  return (
    <div className="space-y-4">
      <Field label="Client name" htmlFor="client-name" requiredMark error={err('name')}>
        <Input
          leadingIcon={<User className="size-4" />}
          id="client-name"
          required
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder="Person or company"
        />
      </Field>

      <Row>
        <Field label="Type" htmlFor="client-type" requiredMark error={err('type')}>
          <Select
            leadingIcon={<Users className="size-4" />}
            id="client-type"
            value={form.type}
            onChange={(event) => update('type', event.target.value as ClientFormValues['type'])}
          >
            {CLIENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Source" htmlFor="client-source" error={err('source')}>
          <Select
            leadingIcon={<Tag className="size-4" />}
            id="client-source"
            value={form.source}
            onChange={(event) => update('source', event.target.value as ClientFormValues['source'])}
          >
            {CLIENT_SOURCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
      </Row>

      <Row>
        <Field label="Status" htmlFor="client-status" error={err('status')}>
          <Select
            leadingIcon={<Tag className="size-4" />}
            id="client-status"
            value={form.status}
            onChange={(event) => update('status', event.target.value as ClientFormValues['status'])}
          >
            {CLIENT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Assigned branches" htmlFor="client-location" requiredMark error={err('locationIds', 'locationId')}>
          <MultiSelect
            leadingIcon={<MapPin className="size-4" />}
            id="client-location"
            minSelected={1}
            placeholder="Select branches"
            value={form.locationIds}
            onChange={(locationIds) => update('locationIds', locationIds)}
            options={locationChoices.map((location) => ({
              value: location.id,
              label: location.city ? `${location.name} · ${location.city}` : location.name,
            }))}
          />
        </Field>
      </Row>

      <Field
        label="Birthday"
        htmlFor="client-birthday"
        hint="An SMS can be sent on this day when Messages → Client birthday is on and a phone number is saved."
        error={err('birthday')}
      >
        <Input
          leadingIcon={<Cake className="size-4" />}
          id="client-birthday"
          type="date"
          value={form.birthday}
          onChange={(event) => update('birthday', event.target.value)}
        />
      </Field>

      <Row className="sm:grid-cols-3">
        <Field label="Email" htmlFor="client-email" error={err('email')}>
          <Input
            leadingIcon={<Mail className="size-4" />}
            id="client-email"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            placeholder="name@example.com"
          />
        </Field>
        <Field label="Phone" htmlFor="client-phone" error={err('phone')}>
          <Input
            leadingIcon={<Phone className="size-4" />}
            id="client-phone"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            onBlur={() => update('phone', formatPhone(form.phone))}
            placeholder="+1 …"
          />
        </Field>
        <Field
          label="Secondary phone"
          htmlFor="client-secondary-phone"
          error={err('secondaryPhone')}
        >
          <Input
            leadingIcon={<Phone className="size-4" />}
            id="client-secondary-phone"
            value={form.secondaryPhone}
            onChange={(event) => update('secondaryPhone', event.target.value)}
            onBlur={() => update('secondaryPhone', formatPhone(form.secondaryPhone))}
          />
        </Field>
      </Row>

      <Row>
      <Field
        label="Address"
        htmlFor="client-address-line1"
        error={err('addressLine1', 'address.line1', 'address')}
      >
        <Input
          leadingIcon={<MapPin className="size-4" />}
          id="client-address-line1"
          value={form.addressLine1}
          onChange={(event) =>
            update('addressLine1', event.target.value, ['address.line1', 'address'])
          }
          placeholder="Street address"
        />
      </Field>
      <Field
        label="Address line 2"
        htmlFor="client-address-line2"
        error={err('addressLine2', 'address.line2')}
      >
        <Input
          leadingIcon={<MapPin className="size-4" />}
          id="client-address-line2"
          value={form.addressLine2}
          onChange={(event) =>
            update('addressLine2', event.target.value, ['address.line2'])
          }
        />
      </Field>
      </Row>
      <Row className="sm:grid-cols-3">
        <Field label="City" htmlFor="client-city" error={err('city', 'address.city')}>
          <Input
            leadingIcon={<MapPin className="size-4" />}
            id="client-city"
            value={form.city}
            onChange={(event) => update('city', event.target.value, ['address.city'])}
          />
        </Field>

        <Field label="State" htmlFor="client-state" error={err('state', 'address.state')}>
          <Input
            leadingIcon={<MapPin className="size-4" />}
            id="client-state"
            value={form.state}
            onChange={(event) => update('state', event.target.value, ['address.state'])}
          />
        </Field>
        <Field
          label="Postal code"
          htmlFor="client-postal"
          error={err('postalCode', 'address.postalCode')}
        >
          <Input
            leadingIcon={<Hash className="size-4" />}
            id="client-postal"
            value={form.postalCode}
            onChange={(event) =>
              update('postalCode', event.target.value, ['address.postalCode'])
            }
          />
        </Field>
      </Row>

      <Field
        label="Map location"
        htmlFor="client-map"
        hint="Search for a place, or drop a pin. Choosing a result fills the address, city, and state."
      >
        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-[18px] border border-line/70 bg-cream-200/50 dark:border-white/10 dark:bg-white/5" />
          }
        >
          <MapPicker
            value={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null}
            address={{
              street: form.addressLine1,
              city: form.city,
              state: form.state,
              postalCode: form.postalCode,
            }}
            onSelect={applySuggestion}
            onChange={(point) =>
              onChange({
                ...formRef.current,
                lat: point?.lat ?? null,
                lng: point?.lng ?? null,
              })
            }
          />
        </Suspense>
      </Field>

      <Field label="Notes" htmlFor="client-notes" error={err('notes')}>
        <Textarea
          leadingIcon={<FileText className="size-4" />}
          id="client-notes"
          value={form.notes}
          onChange={(event) => update('notes', event.target.value)}
          placeholder="Anything useful about this client"
        />
      </Field>
    </div>
  )
}
