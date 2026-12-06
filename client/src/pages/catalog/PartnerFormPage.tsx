import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, Handshake, Mail, Phone, Plus, Trash2, User } from 'lucide-react'
import {
  Alert,
  Button,
  Field,
  Input,
  PageHeader,
  RecordSkeleton,
  SearchableSelect,
  Select,
  Stack,
  Toggle,
  crumb,
} from '../../components/ui'
import { useFormDirty } from '../../hooks/useFormDirty'
import { getErrorMessage } from '../../lib/api'
import { newId } from '../../lib/id'
import {
  PARTNER_TRADES,
  partnerTypeFromRoles,
  type PartnerType,
} from '../../lib/partnerTrades'
import { catalogService } from '../../services'
import { collectPages } from '../../services/pagination'
import { type ServiceRecord, type ServiceUnit } from '../../types/catalog'

type ServiceRow = {
  key: string
  serviceId: string
  serviceName: string
  rate: string
  unit: ServiceUnit
}

type PartnerForm = {
  name: string
  type: PartnerType
  trade: string
  contactName: string
  phone: string
  email: string
  notes: string
  isActive: boolean
  services: ServiceRow[]
}

const emptyForm: PartnerForm = {
  name: '',
  type: 'subcontractor',
  trade: '',
  contactName: '',
  phone: '',
  email: '',
  notes: '',
  isActive: true,
  services: [],
}

export function PartnerFormPage() {
  const { partnerId } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState<PartnerForm>(emptyForm)
  const [services, setServices] = useState<ServiceRecord[]>([])
  const [ready, setReady] = useState(!partnerId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { dirty, syncBaseline } = useFormDirty(form)

  useEffect(() => {
    let cancelled = false
    collectPages((paging) => catalogService.listServices({ activeOnly: false, ...paging }))
      .then((catalog) => {
        if (!cancelled) setServices(catalog)
      })
      .catch(() => {
        if (!cancelled) setServices([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    if (!partnerId) {
      setForm(emptyForm)
      syncBaseline(emptyForm)
      setReady(true)
      return
    }
    setReady(false)
    setError('')
    catalogService
      .getPartner(partnerId)
      .then((partner) => {
        if (cancelled) return
        const next: PartnerForm = {
          name: partner.name ?? '',
          type: partnerTypeFromRoles(partner.roles),
          trade: partner.trade ?? '',
          contactName: partner.contactName ?? '',
          phone: partner.phone ?? '',
          email: partner.email ?? '',
          notes: partner.notes ?? '',
          isActive: partner.isActive !== false,
          services: (partner.services ?? []).map((item) => ({
            key: newId(),
            serviceId: item.serviceId,
            serviceName: item.serviceName ?? '',
            rate: String(item.rate ?? 0),
            unit: item.unit || 'SF',
          })),
        }
        setForm(next)
        syncBaseline(next)
        setReady(true)
      })
      .catch((err) => {
        if (cancelled) return
        setError(getErrorMessage(err))
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [partnerId, syncBaseline])

  const needsTrade = form.type === 'subcontractor' || form.type === 'both'

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (needsTrade && !form.trade) {
      setError('Choose a trade for this subcontractor.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        ...(needsTrade ? { trade: form.trade } : {}),
        contactName: form.contactName.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim(),
        notes: form.notes.trim() || undefined,
        isActive: form.isActive,
        services: form.services
          .filter((row) => row.serviceId)
          .map((row) => ({
            serviceId: row.serviceId,
            rate: Number(row.rate || 0),
            unit: services.find((item) => item._id === row.serviceId)?.unit || row.unit,
          })),
      }
      if (partnerId) await catalogService.updatePartner(partnerId, payload)
      else await catalogService.createPartner(payload)
      navigate('/app/partners')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const title = partnerId ? 'Edit partner' : 'Add partner'
  const serviceOptions = [
    ...services.map((service) => ({
      value: service._id,
      label: service.isDesign ? `${service.name} · Design` : service.name,
    })),
    ...form.services
      .filter((row) => row.serviceId && !services.some((service) => service._id === row.serviceId))
      .map((row) => ({ value: row.serviceId, label: row.serviceName || 'Service' })),
  ]

  if (partnerId && !ready) {
    return (
      <RecordSkeleton
        layout="form"
        breadcrumbs={[crumb.crm, crumb.partners, crumb.here(title)]}
        icon={<Handshake className="size-5" />}
        title={title}
        description="Choose the partner type, and for each service set the rate. The rate uses that service's unit."
      />
    )
  }

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.partners, crumb.here(title)]}
        icon={<Handshake className="size-5" />}
        title={title}
        description="Choose the partner type, and for each service set the rate. The rate uses that service's unit."
        actions={
          <>
            <Button type="button" variant="outline" disabled={saving} onClick={() => navigate('/app/partners')}>
              Cancel
            </Button>
            <Button type="submit" form="partner-form" disabled={saving || !dirty}>
              <Check className="size-4" />
              {saving ? 'Saving…' : 'Save partner'}
            </Button>
          </>
        }
      />
      <form id="partner-form" className="space-y-5" onSubmit={onSubmit}>
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Name" htmlFor="partner-name" requiredMark className="sm:col-span-2">
            <Input
              leadingIcon={<Handshake className="size-4" />}
              id="partner-name"
              required
              value={form.name}
              placeholder="Company or person"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <Field label="Contact" htmlFor="partner-contact">
            <Input
              leadingIcon={<User className="size-4" />}
              id="partner-contact"
              value={form.contactName}
              onChange={(event) => setForm({ ...form, contactName: event.target.value })}
            />
          </Field>
          <Field label="Phone" htmlFor="partner-phone">
            <Input
              leadingIcon={<Phone className="size-4" />}
              id="partner-phone"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
          </Field>
          <Field label="Email" htmlFor="partner-email" className="sm:col-span-2">
            <Input
              leadingIcon={<Mail className="size-4" />}
              id="partner-email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </Field>
          <Field label="Partner type" htmlFor="partner-type" requiredMark>
            <Select
              id="partner-type"
              value={form.type}
              onChange={(event) => {
                const type = event.target.value as PartnerType
                setForm({ ...form, type, trade: type === 'designer' ? '' : form.trade })
              }}
            >
              <option value="subcontractor">Subcontractor</option>
              <option value="designer">Designer</option>
              <option value="both">Subcontractor and designer</option>
            </Select>
          </Field>
          {needsTrade ? (
            <Field label="Trade" htmlFor="partner-trade" requiredMark>
              <SearchableSelect
                id="partner-trade"
                value={form.trade}
                placeholder="Select trade"
                searchPlaceholder="Search trades"
                options={PARTNER_TRADES.map((trade) => ({ value: trade.id, label: trade.label }))}
                onChange={(trade) => setForm({ ...form, trade })}
              />
            </Field>
          ) : (
            <div className="flex items-end">
              <Toggle
                checked={form.isActive}
                onChange={(isActive) => setForm({ ...form, isActive })}
                label="Active"
              />
            </div>
          )}
          {needsTrade ? (
            <div className="flex items-end">
              <Toggle
                checked={form.isActive}
                onChange={(isActive) => setForm({ ...form, isActive })}
                label="Active"
              />
            </div>
          ) : null}
          <Field label="Notes" htmlFor="partner-notes" className="sm:col-span-2 lg:col-span-4">
            <Input
              id="partner-notes"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </Field>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-ink">Services and rates</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  services: [
                    ...current.services,
                    { key: newId(), serviceId: '', serviceName: '', rate: '', unit: 'SF' },
                  ],
                }))
              }
            >
              <Plus className="size-4" />
              Add service
            </Button>
          </div>
          {form.services.length === 0 ? (
            <p className="text-sm text-muted">
              No services yet. Add a service and the rate you charge for it. The rate uses that service&apos;s unit.
            </p>
          ) : (
            form.services.map((row) => (
              <div key={row.key} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_5.5rem_auto]">
                <SearchableSelect
                  value={row.serviceId}
                  placeholder="Service"
                  searchPlaceholder="Search services"
                  options={serviceOptions}
                  onChange={(serviceId) =>
                    setForm((current) => ({
                      ...current,
                      services: current.services.map((item) =>
                        item.key === row.key
                          ? {
                              ...item,
                              serviceId,
                              serviceName:
                                services.find((service) => service._id === serviceId)?.name ??
                                item.serviceName,
                              unit: services.find((service) => service._id === serviceId)?.unit ?? item.unit,
                            }
                          : item,
                      ),
                    }))
                  }
                />
                <Input
                  leadingIcon={<span className="text-[13px] font-semibold">$</span>}
                  type="number"
                  min="0"
                  step="0.01"
                  aria-label="Rate"
                  value={row.rate}
                  placeholder="Rate"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      services: current.services.map((item) =>
                        item.key === row.key ? { ...item, rate: event.target.value } : item,
                      ),
                    }))
                  }
                />
                <Input
                  aria-label="Unit"
                  readOnly
                  tabIndex={-1}
                  value={
                    services.find((service) => service._id === row.serviceId)?.unit ||
                    (row.serviceId ? row.unit : '')
                  }
                  placeholder="Unit"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Remove service"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      services: current.services.filter((item) => item.key !== row.key),
                    }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </form>
    </Stack>
  )
}
