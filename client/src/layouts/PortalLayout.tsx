import { ChevronDown, FileText, FolderKanban, LogOut, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { CompanyNameMark } from '../components/brand/CompanyNameMark'
import { CultivateLogo } from '../components/brand/CultivateLogo'
import { ThemeToggle } from '../components/theme/ThemeToggle'
import { getErrorMessage } from '../lib/api'
import { useAuthStore } from '../store/authStore'

const links = [
  { to: '/portal', label: 'My dashboard', icon: FolderKanban },
  { to: '/portal/projects', label: 'Projects', icon: FolderKanban },
  { to: '/portal/documents', label: 'Documents', icon: FileText },
  { to: '/portal/payments', label: 'Payments', icon: Wallet },
]

export function PortalLayout() {
  const navigate = useNavigate()
  const organization = useAuthStore((state) => state.organization)
  const memberships = useAuthStore((state) => state.memberships)
  const user = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const switchOrganization = useAuthStore((state) => state.switchOrganization)
  const [menuOpen, setMenuOpen] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const companyName = organization?.name?.trim() || 'Cultivate'
  const nameParts = companyName.split(/\s+/)
  const accent = nameParts.length > 1 ? nameParts.pop() : ''

  async function switchTo(organizationId: string) {
    try {
      await switchOrganization(organizationId)
      setSwitchError('')
      setMenuOpen(false)
      navigate(useAuthStore.getState().membership?.memberKind === 'client' ? '/portal' : '/app')
    } catch (error) {
      setSwitchError(getErrorMessage(error))
    }
  }

  return (
    <div className="portal-shell relative min-h-screen overflow-hidden text-ink">
      <header className="relative z-30 border-b border-line/55 bg-cream-50/95">
        <div className="mx-auto flex h-[54px] max-w-[1600px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link to="/portal" aria-label="My dashboard" className="flex min-w-0 items-center gap-2.5">
            {organization?.logoUrl ? <CultivateLogo variant="mark" src={organization.logoUrl} title={companyName} size="sm" className="size-8 rounded-lg" /> : <CompanyNameMark name={companyName} compact className="size-8 rounded-lg" />}
            <span className="truncate text-[20px] font-extrabold tracking-tight">{nameParts.join(' ')}{accent ? <span className="text-green-700 dark:text-forest-300"> {accent}</span> : null}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <div className="relative">
            <button type="button" aria-expanded={menuOpen} aria-haspopup="menu" onClick={() => setMenuOpen((value) => !value)} className="flex min-w-0 items-center gap-2 rounded-full border border-line/65 bg-cream-50 px-2 py-1 pr-3 text-sm font-semibold shadow-soft transition hover:border-forest-300 sm:gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-forest-100 text-forest-700 dark:bg-cream-200 dark:text-forest-300"><span className="text-sm font-bold">{user?.firstName?.slice(0, 1)?.toUpperCase() ?? 'C'}</span></span>
              <span className="max-w-32 truncate sm:max-w-44">{[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'My account'}</span>
              <ChevronDown className={`size-4 transition ${menuOpen ? 'rotate-180' : ''}`} />
            </button>
            {menuOpen ? <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-40 w-64 rounded-2xl border border-line bg-cream-50 p-2 shadow-card">
              <p className="px-3 pb-2 pt-1 text-xs font-semibold text-muted">{organization?.name ?? 'Client portal'}</p>
              {links.map(({ to, label, icon: Icon }) => <Link key={to} role="menuitem" to={to} onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-forest-100 dark:hover:bg-cream-200"><Icon className="size-4 text-forest-700 dark:text-forest-300" />{label}</Link>)}
              {memberships.length > 1 ? <div className="mt-2 border-t border-line px-3 py-3"><label htmlFor="portal-workspace" className="mb-1 block text-xs font-semibold text-muted">Workspace</label><select id="portal-workspace" value={organization?.id ?? ''} onChange={(event) => void switchTo(event.target.value)} className="w-full rounded-lg border border-line bg-cream-50 p-2 text-sm">{memberships.map((item) => <option key={item.membershipId} value={item.organizationId}>{item.organizationName} · {item.memberKind === 'client' ? 'Portal' : 'Staff'}</option>)}</select></div> : null}
              <div className="mt-2 border-t border-line pt-2"><button role="menuitem" type="button" onClick={() => void logout().then(() => navigate('/login'))} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-forest-100 dark:hover:bg-cream-200"><LogOut className="size-4" />Sign out</button></div>
              {switchError ? <p role="alert" className="px-3 py-2 text-xs text-danger">{switchError}</p> : null}
            </div> : null}
            </div>
          </div>
        </div>
      </header>
      <div aria-hidden="true" className="portal-leaf-ornament" />
      <main className="relative z-10 mx-auto max-w-[1600px] px-5 pb-6 pt-4 sm:px-8 lg:px-8"><Outlet /></main>
    </div>
  )
}
