import { useEffect, useState } from 'react'
import { Copy, KeyRound, Mail, ShieldOff } from 'lucide-react'
import { Alert, Button, SectionCard } from '../../components/ui'
import { api, getErrorMessage } from '../../lib/api'
import { formatDate } from '../../lib/formatDate'

type PortalAccess = { email: string | null; memberships: Array<{ id: string; status: string; email: string }>; invites: Array<{ id: string; email: string; expiresAt: string }> }

export function ClientPortalAccessPanel({ clientId }: { clientId: string }) {
  const [access, setAccess] = useState<PortalAccess | null>(null)
  const [error, setError] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [busy, setBusy] = useState(false)
  async function load() {
    const { data } = await api.get<{ data: PortalAccess }>(`/clients/${clientId}/portal-access`)
    setAccess(data.data)
  }
  useEffect(() => { let active = true; void api.get<{ data: PortalAccess }>(`/clients/${clientId}/portal-access`).then(({ data }) => { if (active) setAccess(data.data) }).catch((err) => { if (active) setError(getErrorMessage(err)) }); return () => { active = false } }, [clientId])
  async function run(action: () => Promise<void>) { setBusy(true); setError(''); try { await action(); await load() } catch (err) { setError(getErrorMessage(err)) } finally { setBusy(false) } }
  return <SectionCard icon={<KeyRound />} title="Portal access">
    <p className="mb-4 text-sm text-muted">Invite this client to a private, read-only view of their projects, documents and payments.</p>
    {error ? <Alert variant="error" className="mb-4">{error}</Alert> : null}
    {!access ? <p className="text-sm text-muted">Loading access…</p> : <div className="space-y-4">
      <div className="rounded-xl border border-line bg-cream-100 px-4 py-3 text-sm"><span className="text-muted">Invite email</span><strong className="ml-3">{access.email || 'Add a client email first'}</strong></div>
      {access.memberships.map((member) => <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3"><div><p className="text-sm font-semibold">{member.email}</p><p className="text-xs capitalize text-muted">{member.status} portal access</p></div>{member.status === 'active' ? <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await api.post(`/clients/${clientId}/portal-memberships/${member.id}/disable`) })}><ShieldOff className="size-4" /> Disable</Button> : null}</div>)}
      {access.invites.map((invite) => <div key={invite.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3"><div><p className="text-sm font-semibold">Pending invitation · {invite.email}</p><p className="text-xs text-muted">Expires {formatDate(invite.expiresAt)}</p></div><Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(async () => { await api.delete(`/clients/${clientId}/portal-invites/${invite.id}`) })}>Revoke</Button></div>)}
      <Button size="sm" disabled={busy || !access.email || access.memberships.some((item) => item.status === 'active')} onClick={() => void run(async () => { const { data } = await api.post<{ data: { inviteUrl?: string } }>(`/clients/${clientId}/portal-invites`); setInviteUrl(data.data.inviteUrl ?? '') })}><Mail className="size-4" /> {access.invites.length ? 'Resend invite' : 'Send portal invite'}</Button>
      {inviteUrl ? <div className="rounded-xl bg-forest-50 p-3 text-xs dark:bg-forest-800/30"><p className="mb-2 text-muted">Email delivery is unavailable. Share this invite link directly.</p><div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{inviteUrl}</span><button type="button" onClick={() => void navigator.clipboard.writeText(inviteUrl)} aria-label="Copy invite link"><Copy className="size-4" /></button></div></div> : null}
    </div>}
  </SectionCard>
}
