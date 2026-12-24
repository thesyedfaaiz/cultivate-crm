import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  ChevronDown,
  ClipboardCheck,
  ContactRound,
  FileSignature,
  FileText,
  DraftingCompass,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  MessageSquare,
  LogOut,
  MapPin,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  ScrollText,
  Shield,
  Shovel,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CompanyNameMark } from '../components/brand/CompanyNameMark'
import { formatPhone } from '../lib/phone'
import { CultivateLogo } from '../components/brand/CultivateLogo'
import { useCompanyFavicon } from '../components/brand/useCompanyFavicon'
import { ThemeToggle } from '../components/theme/ThemeToggle'
import { Avatar, ConfirmDialog, IconButton, Select, outlineIconButtonClass } from '../components/ui'
import { cn } from '../lib/cn'
import { designHomeKind } from '../lib/designAccess'
import { useAuthStore } from '../store/authStore'
import { getErrorMessage } from '../lib/api'

const SIDEBAR_COLLAPSED_KEY = 'cultivate-sidebar-collapsed'

const links = [
  { to: '/app', label: 'Command Center', icon: LayoutDashboard, end: true, permission: 'dashboard.grid' },
  { to: '/app/clients', label: 'Clients', icon: ContactRound, permission: 'clients.view' },
  { to: '/app/quotes', label: 'Quotes', icon: FileText, permission: 'quotes.view' },
  { to: '/app/contracts', label: 'Contracts', icon: FileSignature, permission: 'contracts.view' },
  { to: '/app/projects', label: 'Projects', icon: FolderKanban, permission: 'projects.view' },
  { to: '/app/design', label: 'Design & approval', icon: DraftingCompass, permission: 'drawings.view' },
  { to: '/app/messages', label: 'Messages', icon: MessageSquare, permission: 'communications.view' },
  { to: '/app/services', label: 'Services', icon: Shovel, permission: 'catalog.view' },
  { to: '/app/materials', label: 'Materials', icon: Package, permission: 'catalog.view' },
  { to: '/app/vendors', label: 'Vendors', icon: Store, permission: 'vendors.view' },
  { to: '/app/partners', label: 'Partners', icon: Handshake, permission: 'partners.view' },
  { to: '/app/finance', label: 'Finance', icon: Wallet, permission: 'payments.view' },
  { to: '/app/settings/company', label: 'Company', icon: Building2, permission: 'settings.view' },
  { to: '/app/settings/locations', label: 'Office locations', icon: MapPin, permission: 'locations.manage' },
  { to: '/app/settings/users', label: 'Users', icon: Users, permission: 'users.view' },
  { to: '/app/settings/roles', label: 'Roles', icon: Shield, permission: 'roles.view' },
  { to: '/app/settings/approval-limits', label: 'Approval limits', icon: Scale, permission: 'approval_limits.manage' },
  { to: '/app/settings/approvals', label: 'Approvals', icon: ClipboardCheck, permission: 'approvals.view' },
  { to: '/app/settings/audit', label: 'Audit Log', icon: ScrollText, permission: 'audit.view' },
]

export function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const homeLabel = designHomeKind(hasPermission) ? 'Dashboard' : 'Command Center'
  const organization = useAuthStore((state) => state.organization)
  useCompanyFavicon(organization?.logoUrl)
  const membership = useAuthStore((state) => state.membership)
  const memberships = useAuthStore((state) => state.memberships)
  const logout = useAuthStore((state) => state.logout)
  const switchOrganization = useAuthStore((state) => state.switchOrganization)
  const fullName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'User'
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  })
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
    setProfileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    if (!profileOpen) return

    function onPointerDown(event: MouseEvent) {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileOpen(false)
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setProfileOpen(false)
    }

    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [profileOpen])

  useEffect(() => {
    if (!mobileOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [mobileOpen])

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
    <div className="cultivate-app-shell min-h-screen w-full">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-forest-950/45 backdrop-blur-[4px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'cultivate-sidebar relative z-50 flex h-dvh flex-col overflow-hidden',
          'fixed inset-y-0 left-0 w-[248px] transition-[width,transform] duration-300 lg:z-30',
          collapsed && 'lg:w-[76px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        )}
      >
        <div
          className={cn(
            'flex shrink-0 items-center gap-2 pt-4 pb-3',
            collapsed ? 'justify-center px-2' : 'px-4',
          )}
        >
          {organization?.logoUrl ? (
            <CultivateLogo
              variant={collapsed ? 'mark' : 'full'}
              size="md"
              src={organization.logoUrl}
              title={organization.name}
              className={cn(!collapsed && 'min-w-0 flex-1')}
            />
          ) : (
            <>
              <CompanyNameMark
                name={organization?.name || 'Company'}
                className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}
              />
              <CompanyNameMark
                name={organization?.name || 'Company'}
                compact
                className={cn('hidden', collapsed && 'lg:flex')}
              />
            </>
          )}
          <button
            type="button"
            className="cultivate-glass-soft inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted hover:text-ink lg:hidden"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <X className="size-5" />
          </button>
        </div>

        <nav
          className={cn(
            'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-2',
            collapsed ? 'px-2 lg:px-1.5' : 'px-2.5',
          )}
        >
          <div className={cn('flex flex-col gap-1', collapsed && 'lg:items-center lg:gap-1.5')}>
            {links.filter((link) => hasPermission(link.permission)).map((link) => {
              const Icon = link.icon
              const label = link.to === '/app' ? homeLabel : link.label
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex cursor-pointer items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition',
                      collapsed &&
                        'lg:size-11 lg:shrink-0 lg:justify-center lg:gap-0 lg:p-0 lg:px-0 lg:py-0',
                      isActive
                        ? 'cultivate-nav-active cultivate-brand-fill'
                        : 'text-muted hover:bg-cream-100 hover:text-ink dark:hover:bg-white/8',
                    )
                  }
                >
                  <Icon className={cn('shrink-0', collapsed ? 'size-4 lg:size-5' : 'size-4')} />
                  <span className={cn(collapsed && 'lg:hidden')}>{label}</span>
                </NavLink>
              )
            })}
          </div>
        </nav>

        <div
          className={cn(
            'flex shrink-0 items-center gap-1 border-t border-line p-2 dark:border-white/10',
            collapsed && 'lg:flex-col lg:items-center lg:px-1.5',
          )}
        >
          <div className={cn('relative min-w-0 flex-1', collapsed && 'lg:flex-none')} ref={profileMenuRef}>
            <button
              type="button"
              className={cn(
                'flex w-full cursor-pointer items-center gap-2.5 rounded-full py-1 pr-2 pl-1 text-left transition hover:bg-cream-100 dark:hover:bg-white/8',
                collapsed && 'lg:size-11 lg:justify-center lg:p-0',
              )}
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              aria-label="Account"
              title={fullName}
              onClick={() => setProfileOpen((value) => !value)}
            >
              <Avatar name={fullName} size="sm" />
              <div className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
                <div className="truncate text-sm font-semibold text-ink">{fullName}</div>
                <div className="truncate text-xs text-muted">
                  {organization?.name ?? 'Workspace'}
                </div>
              </div>
              <ChevronDown
                className={cn(
                  'size-3.5 shrink-0 text-muted transition',
                  collapsed && 'lg:hidden',
                  profileOpen && 'rotate-180',
                )}
              />
            </button>

            {profileOpen ? (
              <div
                role="menu"
                className={cn(
                  'absolute z-50 overflow-hidden rounded-[18px] border border-line/80 bg-cream-50 p-1.5 shadow-[0_18px_48px_rgba(21,47,18,0.28)] dark:border-white/10 dark:bg-cream-100',
                  'bottom-[calc(100%+0.5rem)] left-0 w-[232px]',
                  collapsed && 'lg:bottom-0 lg:left-[calc(100%+0.5rem)] lg:w-64',
                )}
              >
                <div className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={fullName} size="md" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-ink">{fullName}</div>
                      <div className="truncate text-xs text-muted">{user?.email}</div>
                    </div>
                  </div>
                  {memberships.length > 1 ? (
                    <div className="mt-3">
                      <Select
                        className="w-full"
                        value={organization?.id}
                        onChange={(event) => void switchOrganization(event.target.value).then(() => { setSwitchError(''); navigate(useAuthStore.getState().membership?.memberKind === 'client' ? '/portal' : '/app') }).catch((error) => setSwitchError(getErrorMessage(error)))}
                        aria-label="Switch organization"
                      >
                        {memberships.map((item) => (
                          <option key={item.organizationId} value={item.organizationId}>
                            {item.organizationName} · {item.memberKind === 'client' ? 'Portal' : 'Staff'}
                          </option>
                        ))}
                      </Select>
                      {switchError ? <p role="alert" className="mt-2 text-xs text-danger">{switchError}</p> : null}
                    </div>
                  ) : null}
                  <div className="mt-3 space-y-1.5 rounded-2xl border border-line/60 bg-cream-100/90 px-3 py-2.5 text-xs dark:border-white/8 dark:bg-white/5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Organization</span>
                      <span className="max-w-[9.5rem] text-right font-semibold text-ink">
                        {organization?.name ?? '—'}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Role</span>
                      <span className="font-semibold text-ink">
                        {membership?.isOwner ? 'Owner' : 'Member'}
                      </span>
                    </div>
                    {user?.phone ? (
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-muted">Phone</span>
                        <span className="font-semibold text-ink">{formatPhone(user.phone)}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-danger transition hover:bg-red-500/10"
                  onClick={() => {
                    setProfileOpen(false)
                    setLogoutOpen(true)
                  }}
                >
                  <LogOut className="size-4" />
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
          <ThemeToggle />
          <IconButton
            className={cn(outlineIconButtonClass, 'hidden shrink-0 lg:inline-flex')}
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </IconButton>
        </div>
      </aside>

      <div
        className={cn(
          'flex min-h-screen min-w-0 w-full flex-col overflow-x-clip transition-[padding] duration-300',
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]',
        )}
      >
        <div className="px-4 pt-4 lg:hidden">
          <button
            type="button"
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/8"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-5" />
          </button>
        </div>
        <main className="flex-1 px-4 pt-3 pb-6 sm:px-5 lg:px-7 lg:py-6">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => void confirmLogout()}
        title="Sign out?"
        description="You will need to sign in again to access this workspace."
        icon={<LogOut className="size-5" />}
        confirmLabel="Sign out"
        busyLabel="Signing out…"
        busy={loggingOut}
      >
        <p className="text-sm text-muted">
          Signed in as <span className="font-semibold text-ink">{fullName}</span>
          {organization?.name ? (
            <span>
              {' · '}
              <span className="font-medium text-ink">{organization.name}</span>
            </span>
          ) : null}
          .
        </p>
      </ConfirmDialog>
    </div>
  )
}
