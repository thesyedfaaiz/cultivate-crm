import {
  Field,
  Input,
  Row,
  Select,
  Textarea,
} from '../../components/ui'
import {
  CLIENT_SOURCE_OPTIONS,
  CLIENT_STATUS_OPTIONS,
  CLIENT_TYPE_OPTIONS,
  type ClientFormValues,
} from '../../types/client'
import type { AuthLocation } from '../../types/auth'

export function ClientFormFields({
  form,
  locations,
  onChange,
  errorFor,
  clearField,
}: {
  form: ClientFormValues
  locations: AuthLocation[]
  onChange: (next: ClientFormValues) => void
  errorFor?: (...names: string[]) => string | undefined
  clearField?: (...names: string[]) => void
}) {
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

  return (
    <div className="space-y-4">
      <Field label="Client name" htmlFor="client-name" requiredMark error={err('name')}>
        <Input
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
        <Field label="Location" htmlFor="client-location" requiredMark error={err('locationId')}>
          <Select
            id="client-location"
            required
            value={form.locationId}
            onChange={(event) => update('locationId', event.target.value)}
          >
            <option value="" disabled>
              Select location
            </option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
                {location.city ? ` · ${location.city}` : ''}
              </option>
            ))}
          </Select>
        </Field>
      </Row>

      <Row>
        <Field label="Email" htmlFor="client-email" error={err('email')}>
          <Input
            id="client-email"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            placeholder="name@example.com"
          />
        </Field>
        <Field label="Phone" htmlFor="client-phone" error={err('phone')}>
          <Input
            id="client-phone"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            placeholder="+1 …"
          />
        </Field>
      </Row>

      <Field
        label="Secondary phone"
        htmlFor="client-secondary-phone"
        error={err('secondaryPhone')}
      >
        <Input
          id="client-secondary-phone"
          value={form.secondaryPhone}
          onChange={(event) => update('secondaryPhone', event.target.value)}
        />
      </Field>

      <Field
        label="Address"
        htmlFor="client-address-line1"
        error={err('addressLine1', 'address.line1', 'address')}
      >
        <Input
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
          id="client-address-line2"
          value={form.addressLine2}
          onChange={(event) =>
            update('addressLine2', event.target.value, ['address.line2'])
          }
        />
      </Field>
      <Row>
        <Field label="City" htmlFor="client-city" error={err('city', 'address.city')}>
          <Input
            id="client-city"
            value={form.city}
            onChange={(event) => update('city', event.target.value, ['address.city'])}
          />
        </Field>
        <Field label="State" htmlFor="client-state" error={err('state', 'address.state')}>
          <Input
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
            id="client-postal"
            value={form.postalCode}
            onChange={(event) =>
              update('postalCode', event.target.value, ['address.postalCode'])
            }
          />
        </Field>
      </Row>

      <Field label="Notes" htmlFor="client-notes" error={err('notes')}>
        <Textarea
          id="client-notes"
          value={form.notes}
          onChange={(event) => update('notes', event.target.value)}
          placeholder="Anything useful about this client"
        />
      </Field>
    </div>
  )
}
