import { useState } from 'react'
import {
  Bell,
  Building2,
  ContactRound,
  FileSignature,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  ScrollText,
  Settings2,
  Shield,
  Shovel,
  Users,
} from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ThemeToggle } from '../components/theme/ThemeToggle'
import { Avatar, Button, Modal, SearchInput, Select } from '../components/ui'
import { cn } from '../lib/cn'
import { useAuthStore } from '../store/authStore'

const links = [
  { to: '/app', label: 'Command Center', icon: LayoutDashboard, end: true },
  { to: '/app/clients', label: 'Clients', icon: ContactRound },
  { to: '/app/quotes', label: 'Quotes', icon: FileText },
  { to: '/app/contracts', label: 'Contracts', icon: FileSignature },
  { to: '/app/projects', label: 'Projects', icon: FolderKanban },
  { to: '/app/services', label: 'Services', icon: Shovel },
  { to: '/app/settings/company', label: 'Company', icon: Building2 },
  { to: '/app/settings/locations', label: 'Locations', icon: MapPin },
  { to: '/app/settings/users', label: 'Users', icon: Users },
  { to: '/app/settings/roles', label: 'Roles', icon: Shield },
  { to: '/app/settings/approvals', label: 'Approvals', icon: Settings2 },
  { to: '/app/settings/audit', label: 'Audit Log', icon: ScrollText },
]

export function AppLayout() {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const organization = useAuthStore((state) => state.organization)
  const memberships = useAuthStore((state) => state.memberships)
  const logout = useAuthStore((state) => state.logout)
  const switchOrganization = useAuthStore((state) => state.switchOrganization)
  const fullName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'User'
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  async function confirmLogout() {
    setLoggingOut(true)
    try {
      await logout()
      setLogoutOpen(false)
      navigate('/login')
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[248px_1fr]">
      <aside className="cultivate-sidebar relative flex flex-col overflow-hidden text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 pt-6 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-full bg-white/10 ring-1 ring-gold-400/50">
              <span className="text-lg font-black text-gold-300">C</span>
            </div>
            <div>
              <strong className="block text-[15px] tracking-[0.08em] text-white">CULTIVATE</strong>
              <span className="text-[11px] text-white/65">Maintenance & Preservation</span>
            </div>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 pb-6">
          {links.map((link) => {
            const Icon = link.icon
            return (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'flex cursor-pointer items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition',
                    isActive
                      ? 'bg-gradient-to-r from-gold-500 to-gold-600 text-forest-950 shadow-[0_8px_20px_rgba(157,127,48,0.35)]'
                      : 'text-white/80 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <Icon className="size-4 shrink-0" />
                {link.label}
              </NavLink>
            )
          })}
        </nav>

        <div className="relative mt-auto h-36 overflow-hidden">
          <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=600&q=60')] bg-cover bg-center opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-900/40 to-transparent" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line/80 bg-cream-50/85 px-5 py-3.5 backdrop-blur-md lg:px-7">
          <SearchInput placeholder="Search clients, projects, quotes…" className="hidden md:block" />
          <div className="flex items-center gap-3">
            {memberships.length > 1 ? (
              <Select
                className="w-auto min-w-40"
                value={organization?.id}
                onChange={(event) => void switchOrganization(event.target.value)}
                aria-label="Switch organization"
              >
                {memberships.map((item) => (
                  <option key={item.organizationId} value={item.organizationId}>
                    {item.organizationName}
                  </option>
                ))}
              </Select>
            ) : null}
            <ThemeToggle />
            <button
              type="button"
              className="relative cursor-pointer rounded-full border border-line bg-cream-50 p-2 text-muted hover:text-ink"
              aria-label="Notifications"
            >
              <Bell className="size-4" />
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-danger" />
            </button>
            <div className="flex items-center gap-2.5 rounded-full border border-line bg-cream-50 py-1 pr-3 pl-1">
              <Avatar name={fullName} size="sm" />
              <div className="hidden sm:block">
                <div className="text-sm font-semibold text-ink">{fullName}</div>
                <div className="text-[11px] text-muted">{organization?.name ?? 'Administrator'}</div>
              </div>
            </div>
            <button
              type="button"
              className="cursor-pointer rounded-full border border-line bg-cream-50 p-2 text-muted hover:text-ink"
              aria-label="Sign out"
              onClick={() => setLogoutOpen(true)}
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>
        <main className="flex-1 px-5 py-6 lg:px-7">
          <Outlet />
        </main>
      </div>

      <Modal
        open={logoutOpen}
        onClose={() => {
          if (!loggingOut) setLogoutOpen(false)
        }}
        title="Sign out?"
        description="You will need to sign in again to access this workspace."
        icon={<LogOut className="size-5" />}
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setLogoutOpen(false)}
              disabled={loggingOut}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmLogout()} disabled={loggingOut}>
              {loggingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Signed in as <span className="font-semibold text-ink">{fullName}</span>
          {organization?.name ? (
            <>
              {' '}
              · <span className="font-medium text-ink">{organization.name}</span>
            </>
          ) : null}
          .
        </p>
      </Modal>
    </div>
  )
}
